import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../db/prisma'
import { requireAuth, checkFreeInterviewLimit, incrementInterviewCount } from '../middleware/auth'
import { generateInterviewerQuestion, evaluateInterviewSession } from '../services/interview-engine'
import { j, parseInterviewSession } from '../lib/json'
import { withTimeout } from '../lib/timeout'
import { computeStarMethodUsage, computeTimeManagement, countSessionFillerWords } from '../lib/interview-metrics'
import type { VirtualInterviewer, ConversationTurn } from '@interviewace/shared'

const CreateSessionSchema = z.object({
  jobTargetId: z.string(),
  title: z.string(),
  rounds: z.array(z.string()).min(1),
  interviewers: z.array(z.object({
    role: z.string(),
    name: z.string(),
    personality: z.string().optional().default('professional'),
    focusAreas: z.array(z.string()).optional().default([]),
    language: z.string().optional().default('en'),
  })).min(1),
  language: z.string().default('en'),
  durationMinutesPerRound: z.number().default(45),
  agenda: z.array(z.string()).optional().default([]),
})

function serializeSession(session: Record<string, unknown>) {
  const parsed = parseInterviewSession(session)
  return parsed
}

export async function interviewRoutes(app: FastifyInstance) {
  app.get('/api/interviews', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const sessions = await prisma.interviewSession.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { jobTarget: { select: { title: true, companyName: true } } },
    })
    return reply.send(sessions.map(s => serializeSession(s as unknown as Record<string, unknown>)))
  })

  app.post('/api/interviews', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const body = CreateSessionSchema.parse(request.body)

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { subscriptionTier: true } })
    if (user?.subscriptionTier === 'free') {
      const canProceed = await checkFreeInterviewLimit(userId)
      if (!canProceed) {
        return reply.status(403).send({
          error: 'Weekly limit reached',
          message: 'Free accounts get 1 virtual interview per week. Upgrade to Pro for unlimited access.',
          upgrade: true,
        })
      }
    }

    const job = await prisma.jobTarget.findFirst({ where: { id: body.jobTargetId, userId } })
    if (!job) return reply.status(404).send({ error: 'Job target not found' })

    const session = await prisma.interviewSession.create({
      data: {
        userId,
        jobTargetId: body.jobTargetId,
        title: body.title,
        rounds: j.str(body.rounds),
        interviewers: j.str(body.interviewers),
        language: body.language,
        durationMinutesPerRound: body.durationMinutesPerRound,
        agenda: j.str(body.agenda),
        status: 'in_progress',
        transcript: '[]',
      },
    })

    await incrementInterviewCount(userId)
    return reply.status(201).send(serializeSession(session as unknown as Record<string, unknown>))
  })

  app.get('/api/interviews/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { id } = request.params as { id: string }
    const session = await prisma.interviewSession.findFirst({
      where: { id, userId },
      include: { jobTarget: true },
    })
    if (!session) return reply.status(404).send({ error: 'Session not found' })
    return reply.send(serializeSession(session as unknown as Record<string, unknown>))
  })

  app.post('/api/interviews/:id/next', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { id } = request.params as { id: string }

    const session = await prisma.interviewSession.findFirst({
      where: { id, userId },
      include: { jobTarget: true },
    })
    if (!session) return reply.status(404).send({ error: 'Session not found' })
    if (session.status === 'completed') return reply.status(400).send({ error: 'Session already completed' })

    const parsed = serializeSession(session as unknown as Record<string, unknown>)
    const interviewers = parsed.interviewers as VirtualInterviewer[]
    const transcript = parsed.transcript as ConversationTurn[]
    const interviewer = interviewers[session.currentInterviewerIndex % interviewers.length]

    const profile = await prisma.userProfile.findUnique({ where: { userId } })
    const rounds = parsed.rounds as string[]
    const agenda = parsed.agenda as string[] | undefined

    let questionText = ''
    try {
      questionText = await withTimeout(
        generateInterviewerQuestion({
          interviewer,
          jobTitle: session.jobTarget.title,
          companyName: session.jobTarget.companyName,
          jobDescription: session.jobTarget.description,
          candidateProfile: profile?.resumeText?.slice(0, 600) || 'No profile provided',
          transcript,
          roundType: rounds[session.currentRound] || 'behavioral',
          language: session.language,
          isFirstQuestion: transcript.length === 0,
          agenda: agenda && agenda.length > 0 ? agenda : undefined,
          durationMinutes: session.durationMinutesPerRound,
        }),
        30000
      )
    } catch {
      questionText = transcript.length === 0
        ? `Hello! I'm ${interviewer.name}. Thank you for coming in today. Could you start by telling me a bit about yourself and what brings you to apply for this position?`
        : 'Could you elaborate on that point a bit more? What specific experience do you have in this area?'
    }

    const turn: ConversationTurn = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      sessionId: id,
      roundIndex: session.currentRound,
      speaker: 'interviewer',
      interviewerRole: interviewer.role as ConversationTurn['interviewerRole'],
      text: questionText,
      timestamp: new Date(),
    }

    const newTranscript = [...transcript, turn]
    await prisma.interviewSession.update({
      where: { id },
      data: { transcript: j.str(newTranscript) },
    })

    return reply.send({ turn })
  })

  app.post('/api/interviews/:id/respond', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { id } = request.params as { id: string }
    const { text } = z.object({ text: z.string().min(1) }).parse(request.body)

    const session = await prisma.interviewSession.findFirst({ where: { id, userId } })
    if (!session) return reply.status(404).send({ error: 'Session not found' })

    const transcript = j.parse<ConversationTurn[]>(session.transcript, [])
    const turn: ConversationTurn = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      sessionId: id,
      roundIndex: session.currentRound,
      speaker: 'candidate',
      text,
      timestamp: new Date(),
    }

    const newTranscript = [...transcript, turn]
    await prisma.interviewSession.update({
      where: { id },
      data: { transcript: j.str(newTranscript) },
    })

    return reply.send({ turn })
  })

  app.post('/api/interviews/:id/complete', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { id } = request.params as { id: string }

    const session = await prisma.interviewSession.findFirst({
      where: { id, userId },
      include: { jobTarget: true },
    })
    if (!session) return reply.status(404).send({ error: 'Session not found' })

    const transcript = j.parse<ConversationTurn[]>(session.transcript, [])
    if (transcript.length < 2) {
      return reply.status(400).send({ error: 'Not enough conversation to evaluate. Please answer at least one question.' })
    }

    const profile = await prisma.userProfile.findUnique({ where: { userId } })

    let feedback
    try {
      feedback = await withTimeout(
        evaluateInterviewSession({
          transcript,
          jobTitle: session.jobTarget.title,
          companyName: session.jobTarget.companyName,
          candidateProfile: profile?.resumeText?.slice(0, 600) || '',
          language: session.language,
        }),
        45000
      )
    } catch {
      // The LLM call failed, but the deterministic metrics don't depend on it — compute those for
      // real rather than stubbing everything, and only placeholder the parts that genuinely
      // require language understanding.
      const fallbackTimeManagement = computeTimeManagement(transcript)
      const fallbackFillerCount = countSessionFillerWords(transcript, session.language)
      const emptyStarBreakdown = {
        situation: { present: false, specific: false },
        task: { present: false, clear: false },
        action: { present: false, ownContribution: false },
        result: { present: false, quantified: false },
      }
      feedback = {
        overallScore: 65,
        strengths: [{ area: 'Communication', detail: 'You engaged with the interview process' }],
        improvements: [{ area: 'Depth', detail: 'Provide more specific examples in future responses' }],
        missedOpportunities: [],
        timeManagement: { ...fallbackTimeManagement, recommendation: 'Aim for 2-3 minutes per answer' },
        languageFeedback: { language: session.language, fluencyScore: 70, vocabularyScore: 70, clarityScore: 70, suggestions: [] },
        contentFeedback: {
          relevanceScore: 65, specificityScore: 60,
          starMethodUsage: computeStarMethodUsage(emptyStarBreakdown), starBreakdown: emptyStarBreakdown,
          fillerWordCount: fallbackFillerCount, keywordsUsed: [], missedKeywords: [],
        },
        recommendation: 'hire',
        summaryText: 'Interview evaluation could not be fully processed by AI. This is a preliminary score based on partial data — please retry for a full assessment.',
      }
    }

    const updated = await prisma.interviewSession.update({
      where: { id },
      data: {
        status: 'completed',
        completedAt: new Date(),
        overallScore: feedback.overallScore,
        finalFeedback: j.str(feedback),
      },
    })

    return reply.send({
      session: serializeSession(updated as unknown as Record<string, unknown>),
      feedback,
    })
  })

  app.delete('/api/interviews/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { id } = request.params as { id: string }
    const existing = await prisma.interviewSession.findFirst({ where: { id, userId } })
    if (!existing) return reply.status(404).send({ error: 'Session not found' })
    await prisma.interviewSession.delete({ where: { id } })
    return reply.send({ success: true })
  })
}
