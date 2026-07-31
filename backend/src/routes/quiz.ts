import type { FastifyInstance } from 'fastify'
import { prisma } from '../db/prisma'
import { requireAuth } from '../middleware/auth'
import { getAIProvider } from '../services/ai'
import { j, parseQuestion } from '../lib/json'
import { withTimeout } from '../lib/timeout'
import { aiScoreToQuality, DEFAULT_REVIEW_STATE, scheduleNextReview } from '../lib/spaced-repetition'

const FREE_LIMIT = parseInt(process.env.FREE_QUIZ_QUESTIONS_LIMIT || '100')

function shuffle<T>(arr: T[]): T[] {
  return [...arr].sort(() => Math.random() - 0.5)
}

// Orders candidate questions for a "random" quiz session by spaced-repetition priority instead of
// pure chance: questions due for review first, then never-seen questions, then questions the user
// already knows well and isn't due to revisit yet — each tier internally shuffled.
// See docs/02-COMPETITOR-ALGORITHM-RESEARCH.md §3d.
async function prioritizeForReview(userId: string, questionIds: string[]): Promise<string[]> {
  if (questionIds.length === 0) return []
  const now = new Date()
  const states = await prisma.questionReviewState.findMany({
    where: { userId, questionId: { in: questionIds } },
    select: { questionId: true, nextReviewAt: true },
  })
  const nextReviewByQuestion = new Map(states.map(s => [s.questionId, s.nextReviewAt]))

  const due: string[] = []
  const unseen: string[] = []
  const notDue: string[] = []
  for (const id of questionIds) {
    const nextReviewAt = nextReviewByQuestion.get(id)
    if (nextReviewAt === undefined) unseen.push(id)
    else if (nextReviewAt <= now) due.push(id)
    else notDue.push(id)
  }

  return [...shuffle(due), ...shuffle(unseen), ...shuffle(notDue)]
}

export async function quizRoutes(app: FastifyInstance) {
  app.get('/api/quiz/questions', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { jobTargetId, category, priority, limit = '30', offset = '0' } = request.query as Record<string, string>

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { subscriptionTier: true } })
    const isFree = user?.subscriptionTier === 'free'

    const where: Record<string, unknown> = { OR: [{ userId }, { isPublic: true }] }
    if (jobTargetId) where.jobTargetId = jobTargetId
    if (category) where.category = category
    if (priority) where.priority = priority

    const total = await prisma.interviewQuestion.count({ where })
    const effectiveTotal = isFree ? Math.min(total, FREE_LIMIT) : total
    const effectiveOffset = Math.min(parseInt(offset), effectiveTotal)
    const effectiveLimit = isFree
      ? Math.min(parseInt(limit), FREE_LIMIT - effectiveOffset)
      : parseInt(limit)

    const questions = await prisma.interviewQuestion.findMany({
      where,
      take: Math.max(effectiveLimit, 0),
      skip: effectiveOffset,
      orderBy: [
        { priority: 'asc' },
        { sequenceNumber: 'asc' },
        { createdAt: 'asc' },
      ],
      select: {
        id: true, question: true, category: true, priority: true, difficulty: true,
        sequenceNumber: true, tips: true, keywords: true,
      },
    })

    return reply.send({
      questions: questions.map(q => parseQuestion(q as unknown as Record<string, unknown>)),
      total: effectiveTotal,
      isLimited: isFree,
      freeLimit: FREE_LIMIT,
    })
  })

  app.get('/api/quiz/questions/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { id } = request.params as { id: string }
    const question = await prisma.interviewQuestion.findFirst({
      where: { id, OR: [{ userId }, { isPublic: true }] },
    })
    if (!question) return reply.status(404).send({ error: 'Question not found' })
    return reply.send(parseQuestion(question as unknown as Record<string, unknown>))
  })

  app.post('/api/quiz/sessions', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { jobTargetId, mode = 'random', count = 20 } = request.body as {
      jobTargetId?: string; mode?: string; count?: number
    }

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { subscriptionTier: true } })
    const isFree = user?.subscriptionTier === 'free'
    const effectiveCount = Math.min(isFree ? Math.min(count, FREE_LIMIT) : count, 50)

    const where: Record<string, unknown> = { OR: [{ userId }, { isPublic: true }] }
    if (jobTargetId) where.jobTargetId = jobTargetId

    const allQuestions = await prisma.interviewQuestion.findMany({
      where,
      select: { id: true },
      take: isFree ? FREE_LIMIT : undefined,
      orderBy: mode === 'sequential' ? { sequenceNumber: 'asc' } : { createdAt: 'asc' },
    })

    let questionIds = allQuestions.map(q => q.id)
    if (mode === 'random') {
      questionIds = await prioritizeForReview(userId, questionIds)
    }
    questionIds = questionIds.slice(0, effectiveCount)

    if (questionIds.length === 0) {
      return reply.status(400).send({ error: 'No questions available. Generate questions for this job target first.' })
    }

    const session = await prisma.quizSession.create({
      data: {
        userId,
        jobTargetId: jobTargetId || null,
        mode,
        totalQuestions: questionIds.length,
        questionIds: j.str(questionIds),
      },
    })
    return reply.status(201).send({ ...session, questionIds })
  })

  app.get('/api/quiz/sessions/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { id } = request.params as { id: string }
    const session = await prisma.quizSession.findFirst({ where: { id, userId } })
    if (!session) return reply.status(404).send({ error: 'Session not found' })
    return reply.send({ ...session, questionIds: j.parse(session.questionIds, []) })
  })

  app.post('/api/quiz/sessions/:sessionId/answer', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { sessionId } = request.params as { sessionId: string }
    const { questionId, userAnswer, timeSpentSeconds = 60 } = request.body as {
      questionId: string; userAnswer: string; timeSpentSeconds?: number
    }
    if (!userAnswer?.trim()) return reply.status(400).send({ error: 'Answer required' })

    const session = await prisma.quizSession.findFirst({ where: { id: sessionId, userId } })
    if (!session) return reply.status(404).send({ error: 'Session not found' })

    const question = await prisma.interviewQuestion.findFirst({
      where: { id: questionId, OR: [{ userId }, { isPublic: true }] },
    })
    if (!question) return reply.status(404).send({ error: 'Question not found' })

    let aiScore = 5
    let aiFeedback = 'Your answer was received.'
    try {
      const ai = getAIProvider()
      const resp = await withTimeout(
        ai.complete({
          messages: [{
            role: 'user',
            content: `Rate this interview answer 0-10 and give brief feedback.\n\nQuestion: ${question.question}\nSample Answer: ${question.sampleAnswer}\nUser Answer: ${userAnswer}\n\nReturn JSON: {"score":<0-10>,"feedback":"<1-2 sentences>"}\nReturn ONLY the JSON.`,
          }],
          temperature: 0.3,
          maxTokens: 150,
        }),
        20000
      )
      const parsed = JSON.parse(resp.replace(/```json\n?|\n?```/g, '').trim())
      aiScore = Math.min(10, Math.max(0, Number(parsed.score) || 5))
      aiFeedback = parsed.feedback || aiFeedback
    } catch { /* use defaults */ }

    const answer = await prisma.quizAnswer.create({
      data: { sessionId, questionId, userAnswer, aiScore, aiFeedback, timeSpentSeconds },
    })

    const updatedSession = await prisma.quizSession.update({
      where: { id: sessionId },
      data: {
        answeredQuestions: { increment: 1 },
        currentIndex: { increment: 1 },
        score: { increment: aiScore / 10 },
      },
    })

    await prisma.interviewQuestion.update({
      where: { id: questionId },
      data: {
        timesAnswered: { increment: 1 },
        ...(aiScore >= 7 ? { timesCorrect: { increment: 1 } } : {}),
      },
    })

    const existingState = await prisma.questionReviewState.findUnique({
      where: { userId_questionId: { userId, questionId } },
      select: { easeFactor: true, intervalDays: true, repetitions: true },
    })
    const nextState = scheduleNextReview(existingState ?? DEFAULT_REVIEW_STATE, aiScoreToQuality(aiScore))
    await prisma.questionReviewState.upsert({
      where: { userId_questionId: { userId, questionId } },
      update: nextState,
      create: { userId, questionId, ...nextState },
    })

    return reply.send({
      answer,
      correctSampleAnswer: question.sampleAnswer,
      tips: j.parse(question.tips, []),
      nextReviewAt: nextState.nextReviewAt,
      sessionProgress: {
        answered: updatedSession.answeredQuestions,
        total: updatedSession.totalQuestions,
      },
    })
  })
}
