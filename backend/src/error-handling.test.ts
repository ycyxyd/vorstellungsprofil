import Fastify, { type FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { z, ZodError } from 'zod'
import { AppError } from './lib/timeout'

// Mirrors the error handler + content-type parser wiring in index.ts. These are regression tests
// for two bugs found during E2E testing:
//   1. setErrorHandler was registered AFTER the route plugins, so it never applied to them and
//      every Zod validation failure surfaced as a default 500 "Internal Server Error".
//   2. Fastify rejects `Content-Type: application/json` with an empty body, which is exactly what
//      many schedulers send when triggering the notifications cron endpoint.
function buildApp(): FastifyInstance {
  const app = Fastify()

  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body: string, done) => {
    if (body === '') return done(null, {})
    try {
      done(null, JSON.parse(body))
    } catch {
      done(new AppError(400, 'Malformed JSON in request body'), undefined)
    }
  })

  // Must be registered before routes — see index.ts for why.
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      return reply.status(400).send({
        error: 'Validation error',
        details: error.issues.map(i => ({ field: i.path.join('.') || '(body)', message: i.message })),
      })
    }
    if (error.validation) {
      return reply.status(400).send({ error: 'Validation error', details: error.message })
    }
    const statusCode = error.statusCode || 500
    reply.status(statusCode).send({ error: error.message || 'Internal server error' })
  })

  const Schema = z.object({ email: z.string().email(), password: z.string().min(8) })

  app.post('/parse', async (request) => {
    Schema.parse(request.body)
    return { ok: true }
  })
  app.post('/trigger', async () => ({ triggered: true }))
  app.get('/boom', async () => { throw new Error('genuine server fault') })
  app.get('/app-error', async () => { throw new AppError(404, 'Not found') })

  return app
}

describe('global error handler', () => {
  let app: FastifyInstance

  beforeEach(() => { app = buildApp() })
  afterEach(async () => { await app.close() })

  it('returns 400 (not 500) when Zod validation fails', async () => {
    const res = await app.inject({
      method: 'POST', url: '/parse',
      payload: { email: 'not-an-email', password: 'short' },
    })
    expect(res.statusCode).toBe(400)
  })

  it('reports Zod failures as field/message pairs, not raw Zod internals', async () => {
    const res = await app.inject({
      method: 'POST', url: '/parse',
      payload: { email: 'not-an-email', password: 'short' },
    })
    const body = res.json()
    expect(body.error).toBe('Validation error')
    expect(body.details).toEqual([
      { field: 'email', message: expect.any(String) },
      { field: 'password', message: expect.any(String) },
    ])
    // Zod's internal issue shape must not leak to clients.
    expect(JSON.stringify(body)).not.toContain('too_small')
  })

  it('passes valid input through untouched', async () => {
    const res = await app.inject({
      method: 'POST', url: '/parse',
      payload: { email: 'user@example.com', password: 'longenough' },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ ok: true })
  })

  it('still returns 500 for genuine server faults', async () => {
    const res = await app.inject({ method: 'GET', url: '/boom' })
    expect(res.statusCode).toBe(500)
  })

  it('honours AppError status codes', async () => {
    const res = await app.inject({ method: 'GET', url: '/app-error' })
    expect(res.statusCode).toBe(404)
    expect(res.json().error).toBe('Not found')
  })
})

describe('JSON content-type parser', () => {
  let app: FastifyInstance

  beforeEach(() => { app = buildApp() })
  afterEach(async () => { await app.close() })

  it('accepts an empty body with application/json (scheduler-style trigger POST)', async () => {
    const res = await app.inject({
      method: 'POST', url: '/trigger',
      headers: { 'content-type': 'application/json' },
      payload: '',
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ triggered: true })
  })

  it('still parses a normal JSON body', async () => {
    const res = await app.inject({
      method: 'POST', url: '/parse',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email: 'user@example.com', password: 'longenough' }),
    })
    expect(res.statusCode).toBe(200)
  })

  it('rejects malformed JSON with 400 rather than 500', async () => {
    const res = await app.inject({
      method: 'POST', url: '/parse',
      headers: { 'content-type': 'application/json' },
      payload: '{not valid json',
    })
    expect(res.statusCode).toBe(400)
  })
})
