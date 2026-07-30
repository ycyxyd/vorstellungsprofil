import type { FastifyInstance } from 'fastify'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../db/prisma'

const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(2),
  language: z.enum(['en', 'de', 'zh']).default('en'),
})

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
})

export async function authRoutes(app: FastifyInstance) {
  app.post('/api/auth/register', async (request, reply) => {
    const body = RegisterSchema.parse(request.body)

    const existing = await prisma.user.findUnique({ where: { email: body.email } })
    if (existing) {
      return reply.status(409).send({ error: 'Email already registered' })
    }

    const passwordHash = await bcrypt.hash(body.password, 12)
    const user = await prisma.user.create({
      data: {
        email: body.email,
        passwordHash,
        name: body.name,
        language: body.language,
        profile: { create: {} },
      },
      select: { id: true, email: true, name: true, language: true, subscriptionTier: true },
    })

    const token = app.jwt.sign({ userId: user.id }, { expiresIn: '30d' })
    return reply.send({ user, token })
  })

  app.post('/api/auth/login', async (request, reply) => {
    const body = LoginSchema.parse(request.body)
    const user = await prisma.user.findUnique({ where: { email: body.email } })

    if (!user || !await bcrypt.compare(body.password, user.passwordHash)) {
      return reply.status(401).send({ error: 'Invalid credentials' })
    }

    const token = app.jwt.sign({ userId: user.id }, { expiresIn: '30d' })
    const { passwordHash: _, ...safeUser } = user
    return reply.send({ user: safeUser, token })
  })

  app.get('/api/auth/me', { preHandler: [async (req, rep) => { try { await req.jwtVerify() } catch { rep.status(401).send({ error: 'Unauthorized' }) } }] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, language: true, subscriptionTier: true, subscriptionExpiresAt: true },
    })
    return reply.send(user)
  })
}
