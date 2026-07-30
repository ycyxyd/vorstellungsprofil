import type { FastifyRequest, FastifyReply } from 'fastify'
import { prisma } from '../db/prisma'

export async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
  try {
    await request.jwtVerify()
  } catch {
    reply.status(401).send({ error: 'Unauthorized' })
  }
}

export async function requirePro(request: FastifyRequest, reply: FastifyReply) {
  await requireAuth(request, reply)
  const payload = request.user as { userId: string }
  const user = await prisma.user.findUnique({ where: { id: payload.userId } })
  if (!user || user.subscriptionTier === 'free') {
    reply.status(403).send({ error: 'Pro subscription required', upgrade: true })
  }
}

export function getWeekStart(date = new Date()): Date {
  const d = new Date(date)
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1)
  d.setDate(diff)
  d.setHours(0, 0, 0, 0)
  return d
}

export async function checkFreeInterviewLimit(userId: string): Promise<boolean> {
  const weekStart = getWeekStart()
  const record = await prisma.weeklyInterviewCount.findUnique({
    where: { userId_weekStart: { userId, weekStart } },
  })
  const limit = parseInt(process.env.FREE_VIRTUAL_INTERVIEWS_PER_WEEK || '1')
  return !record || record.count < limit
}

export async function incrementInterviewCount(userId: string): Promise<void> {
  const weekStart = getWeekStart()
  await prisma.weeklyInterviewCount.upsert({
    where: { userId_weekStart: { userId, weekStart } },
    update: { count: { increment: 1 } },
    create: { userId, weekStart, count: 1 },
  })
}
