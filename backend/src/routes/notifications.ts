import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../db/prisma'
import { requireAuth } from '../middleware/auth'
import { getWebPushPublicKey, isWebPushConfigured, PushConfigError } from '../services/push'
import { sendDueReviewReminders } from '../services/notifications'

const RegisterSchema = z.discriminatedUnion('platform', [
  z.object({ platform: z.literal('expo'), token: z.string().min(1) }),
  z.object({
    platform: z.literal('web'),
    subscription: z.object({
      endpoint: z.string().url(),
      keys: z.object({ p256dh: z.string(), auth: z.string() }),
    }).passthrough(),
  }),
])

export async function notificationRoutes(app: FastifyInstance) {
  // The browser needs the VAPID public key to create a PushSubscription. Returns 503 with setup
  // guidance rather than a placeholder key, so a misconfigured deploy fails loudly instead of
  // silently registering subscriptions that can never be delivered to.
  app.get('/api/notifications/vapid-public-key', async (_request, reply) => {
    if (!isWebPushConfigured()) {
      return reply.status(503).send({
        error: 'Web push not configured',
        message: 'Set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT. Generate keys with: npx web-push generate-vapid-keys',
      })
    }
    return reply.send({ publicKey: getWebPushPublicKey() })
  })

  app.post('/api/notifications/subscribe', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const body = RegisterSchema.parse(request.body)

    if (body.platform === 'expo') {
      const existing = await prisma.pushSubscription.findFirst({
        where: { userId, platform: 'expo', token: body.token },
      })
      if (existing) return reply.send({ success: true, id: existing.id })
      const created = await prisma.pushSubscription.create({
        data: { userId, platform: 'expo', token: body.token },
      })
      return reply.status(201).send({ success: true, id: created.id })
    }

    if (!isWebPushConfigured()) {
      return reply.status(503).send({
        error: 'Web push not configured',
        message: 'Set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT on the server first.',
      })
    }

    const serialized = JSON.stringify(body.subscription)
    const existing = await prisma.pushSubscription.findFirst({
      where: { userId, platform: 'web', subscription: serialized },
    })
    if (existing) return reply.send({ success: true, id: existing.id })

    const created = await prisma.pushSubscription.create({
      data: { userId, platform: 'web', subscription: serialized },
    })
    return reply.status(201).send({ success: true, id: created.id })
  })

  app.post('/api/notifications/unsubscribe', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { token, endpoint } = request.body as { token?: string; endpoint?: string }

    if (token) {
      await prisma.pushSubscription.deleteMany({ where: { userId, platform: 'expo', token } })
    } else if (endpoint) {
      const webSubs = await prisma.pushSubscription.findMany({ where: { userId, platform: 'web' } })
      const match = webSubs.find(s => {
        try { return (JSON.parse(s.subscription || '{}') as { endpoint?: string }).endpoint === endpoint }
        catch { return false }
      })
      if (match) await prisma.pushSubscription.delete({ where: { id: match.id } })
    } else {
      return reply.status(400).send({ error: 'Provide either an Expo token or a web push endpoint' })
    }

    return reply.send({ success: true })
  })

  app.get('/api/notifications/status', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const subs = await prisma.pushSubscription.findMany({
      where: { userId },
      select: { id: true, platform: true, createdAt: true },
    })
    return reply.send({ subscriptions: subs, webPushConfigured: isWebPushConfigured() })
  })

  // Scheduler entrypoint for spaced-repetition reminders. Protected by a shared secret because
  // it's called by infrastructure, not a logged-in user; refuses to run at all if the secret
  // isn't configured, so it can't be left publicly triggerable by accident.
  app.post('/api/notifications/run-due-reviews', async (request, reply) => {
    const expected = process.env.NOTIFICATIONS_CRON_SECRET
    if (!expected) {
      return reply.status(503).send({
        error: 'Scheduler endpoint disabled',
        message: 'Set NOTIFICATIONS_CRON_SECRET to enable scheduled review reminders.',
      })
    }
    if (request.headers.authorization !== `Bearer ${expected}`) {
      return reply.status(401).send({ error: 'Unauthorized' })
    }

    try {
      const result = await sendDueReviewReminders()
      return reply.send(result)
    } catch (err) {
      if (err instanceof PushConfigError) return reply.status(503).send({ error: err.message })
      throw err
    }
  })
}
