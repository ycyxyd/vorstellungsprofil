import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../../.env') })

import Fastify from 'fastify'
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

  await app.register(rateLimit, { max: 200, timeWindow: '1 minute' })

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

  // Global error handler
  app.setErrorHandler((error, request, reply) => {
    app.log.error(error)
    if (error.validation) {
      return reply.status(400).send({ error: 'Validation error', details: error.message })
    }
    const statusCode = error.statusCode || 500
    reply.status(statusCode).send({ error: error.message || 'Internal server error' })
  })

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
