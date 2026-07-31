import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../../.env') })

import Fastify from 'fastify'
import { ZodError } from 'zod'
import cors from '@fastify/cors'
import jwt from '@fastify/jwt'
import multipart from '@fastify/multipart'
import rateLimit from '@fastify/rate-limit'

import { authRoutes } from './routes/auth'
import { profileRoutes } from './routes/profile'
import { jobRoutes } from './routes/jobs'
import { quizRoutes } from './routes/quiz'
import { interviewRoutes } from './routes/interview'
import { notificationRoutes } from './routes/notifications'
import { AppError } from './lib/timeout'

const app = Fastify({
  logger: process.env.NODE_ENV !== 'production'
    ? { transport: { target: 'pino-pretty', options: { colorize: true } } }
    : true,
})

async function main() {
  await app.register(cors, {
    origin: [process.env.APP_URL || 'http://localhost:3000', 'http://localhost:3001'],
    credentials: true,
  })

  await app.register(jwt, {
    secret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
  })

  await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024 } })

  // Fastify rejects `Content-Type: application/json` with an empty body (FST_ERR_CTP_EMPTY_JSON_BODY).
  // Trigger-style endpoints such as the notifications cron are commonly called by schedulers that
  // send that exact combination, so treat an empty JSON body as `{}` instead of a 400.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body: string, done) => {
    if (body === '') return done(null, {})
    try {
      done(null, JSON.parse(body))
    } catch {
      // Unparseable JSON is a client error. JSON.parse throws a bare SyntaxError with no
      // statusCode, which would otherwise surface as a 500.
      const err = new AppError(400, 'Malformed JSON in request body')
      done(err, undefined)
    }
  })

  await app.register(rateLimit, { max: 200, timeWindow: '1 minute' })

  // MUST be registered before the route plugins below. `await app.register(...)` boots each plugin
  // into its own encapsulated context immediately, and an error handler attached to the parent
  // afterwards never reaches those already-booted children — which is why this handler (including
  // its pre-existing `error.validation` branch) was silently dead code and every route fell back
  // to Fastify's default 500 serializer.
  app.setErrorHandler((error, request, reply) => {
    // Zod throws ZodError from .parse() in the route handlers. It is NOT a Fastify schema
    // validation error, so it has no `error.validation` and would otherwise be reported as a
    // server fault — making clients retry input that can never succeed, and polluting alerting.
    if (error instanceof ZodError) {
      return reply.status(400).send({
        error: 'Validation error',
        // Flatten to field -> message rather than echoing Zod's internal issue objects.
        details: error.issues.map(i => ({ field: i.path.join('.') || '(body)', message: i.message })),
      })
    }

    if (error.validation) {
      return reply.status(400).send({ error: 'Validation error', details: error.message })
    }

    const statusCode = error.statusCode || 500
    // Only 5xx represents an actual server fault worth logging at error level.
    if (statusCode >= 500) app.log.error(error)
    reply.status(statusCode).send({ error: error.message || 'Internal server error' })
  })

  await app.register(authRoutes)
  await app.register(profileRoutes)
  await app.register(jobRoutes)
  await app.register(quizRoutes)
  await app.register(interviewRoutes)
  await app.register(notificationRoutes)

  app.get('/health', () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
    ai: process.env.AI_PROVIDER || 'ollama',
    model: process.env.OLLAMA_DEFAULT_MODEL || 'qwen3.6:27b',
  }))

  const port = parseInt(process.env.PORT || '4000')
  await app.listen({ port, host: '0.0.0.0' })
  console.log(`\n🚀 InterviewAce API → http://localhost:${port}`)
  console.log(`🤖 AI: ${process.env.AI_PROVIDER || 'ollama'} (${process.env.OLLAMA_DEFAULT_MODEL || 'qwen3.6:27b'})`)
  console.log(`📦 DB: SQLite @ backend/prisma/dev.db\n`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
