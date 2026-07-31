import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../db/prisma'
import { requireAuth } from '../middleware/auth'
import { extractCompanyInfo } from '../services/scraper'
import { analyzeProfileForJob, generateInterviewQuestions } from '../services/analysis'
import { j, parseJobTarget, parseUserProfile } from '../lib/json'
import { withTimeout } from '../lib/timeout'
import { notifyJobAnalysisReady } from '../services/notifications'

const CreateJobSchema = z.object({
  title: z.string().min(2),
  domain: z.string().default('other'),
  description: z.string().min(10),
  requirements: z.array(z.string()).default([]),
  niceToHave: z.array(z.string()).default([]),
  companyName: z.string().min(1),
  companyUrl: z.string().url().optional(),
  companyDescription: z.string().optional(),
})

export async function jobRoutes(app: FastifyInstance) {
  app.get('/api/jobs', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const jobs = await prisma.jobTarget.findMany({
      where: { userId },
      include: { assessment: true },
      orderBy: { createdAt: 'desc' },
    })
    return reply.send(jobs.map(j => parseJobTarget(j as unknown as Record<string, unknown>)))
  })

  app.post('/api/jobs', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const body = CreateJobSchema.parse(request.body)

    let companyDescription = body.companyDescription || ''
    let companyCulture = '', companySize = '', industry = ''

    if (body.companyUrl) {
      try {
        const scraped = await withTimeout(extractCompanyInfo(body.companyUrl), 15000)
        companyDescription = scraped.description || companyDescription
        companyCulture = scraped.culture
        companySize = scraped.size
        industry = scraped.industry
      } catch { /* proceed without scraped data */ }
    }

    const job = await prisma.jobTarget.create({
      data: {
        userId,
        title: body.title,
        domain: body.domain,
        description: body.description,
        requirements: j.str(body.requirements),
        niceToHave: j.str(body.niceToHave),
        companyName: body.companyName,
        companyUrl: body.companyUrl,
        companyDescription,
        companyCulture,
        companySize,
        industry,
        strengthAreas: '[]',
        gapAreas: '[]',
        keywordsToHighlight: '[]',
      },
    })

    runAnalysis(job.id, userId).catch(console.error)
    return reply.status(201).send(parseJobTarget(job as unknown as Record<string, unknown>))
  })

  app.get('/api/jobs/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { id } = request.params as { id: string }

    const job = await prisma.jobTarget.findFirst({
      where: { id, userId },
      include: { assessment: true },
    })
    if (!job) return reply.status(404).send({ error: 'Job not found' })
    return reply.send(parseJobTarget(job as unknown as Record<string, unknown>))
  })

  app.put('/api/jobs/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { id } = request.params as { id: string }
    const body = CreateJobSchema.partial().parse(request.body)

    const existing = await prisma.jobTarget.findFirst({ where: { id, userId } })
    if (!existing) return reply.status(404).send({ error: 'Job not found' })

    const updateData: Record<string, unknown> = { ...body }
    if (body.requirements) updateData.requirements = j.str(body.requirements)
    if (body.niceToHave) updateData.niceToHave = j.str(body.niceToHave)
    delete updateData.requirements
    delete updateData.niceToHave
    if (body.requirements !== undefined) updateData.requirements = j.str(body.requirements)
    if (body.niceToHave !== undefined) updateData.niceToHave = j.str(body.niceToHave)

    const updated = await prisma.jobTarget.update({ where: { id }, data: updateData })
    return reply.send(parseJobTarget(updated as unknown as Record<string, unknown>))
  })

  app.delete('/api/jobs/:id', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { id } = request.params as { id: string }
    const existing = await prisma.jobTarget.findFirst({ where: { id, userId } })
    if (!existing) return reply.status(404).send({ error: 'Job not found' })
    await prisma.jobTarget.delete({ where: { id } })
    return reply.send({ success: true })
  })

  app.post('/api/jobs/:id/analyze', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { id } = request.params as { id: string }
    const job = await prisma.jobTarget.findFirst({ where: { id, userId } })
    if (!job) return reply.status(404).send({ error: 'Job not found' })
    runAnalysis(id, userId).catch(console.error)
    return reply.send({ message: 'Analysis started' })
  })

  app.post('/api/jobs/:id/generate-questions', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { id } = request.params as { id: string }
    const { count = 30 } = request.body as { count?: number }

    const job = await prisma.jobTarget.findFirst({ where: { id, userId } })
    if (!job) return reply.status(404).send({ error: 'Job not found' })

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { language: true } })

    let questions: Array<{ question: string; sampleAnswer: string; category: string; priority: string; difficulty: string; tips: string[]; keywords: string[] }> = []
    try {
      questions = await withTimeout(
        generateInterviewQuestions({
          jobTitle: job.title,
          jobDescription: job.description,
          requirements: j.parse(job.requirements, []),
          companyName: job.companyName,
          language: user?.language || 'en',
          count,
        }),
        45000
      )
    } catch (e) {
      return reply.status(408).send({ error: 'Question generation timed out. Please try again.' })
    }

    const existing = await prisma.interviewQuestion.count({ where: { jobTargetId: id } })

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i]
      await prisma.interviewQuestion.create({
        data: {
          jobTargetId: id,
          userId,
          question: q.question,
          sampleAnswer: q.sampleAnswer,
          category: q.category,
          priority: q.priority,
          difficulty: q.difficulty,
          tips: j.str(q.tips),
          keywords: j.str(q.keywords),
          sequenceNumber: existing + i + 1,
          questionTranslations: '{}',
          sampleAnswerTranslations: '{}',
        },
      })
    }

    return reply.send({ created: questions.length })
  })
}

async function runAnalysis(jobId: string, userId: string) {
  const job = await prisma.jobTarget.findUnique({ where: { id: jobId } })
  const profile = await prisma.userProfile.findUnique({ where: { userId } })
  if (!job) return

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { language: true } })

  const skills = profile ? j.parse<string[]>(profile.parsedSkills, []) : []
  const profileText = [
    profile?.resumeText,
    skills.length ? `Skills: ${skills.join(', ')}` : '',
  ].filter(Boolean).join('\n')

  let result
  try {
    result = await withTimeout(
      analyzeProfileForJob({
        profileText: profileText || 'No profile provided',
        jobTitle: job.title,
        jobDescription: job.description,
        jobRequirements: j.parse(job.requirements, []),
        companyName: job.companyName,
        companyDescription: job.companyDescription || undefined,
        language: user?.language || 'en',
      }),
      45000
    )
  } catch { return }

  await prisma.jobTarget.update({
    where: { id: jobId },
    data: {
      matchScore: result.overallScore,
      strengthAreas: j.str(result.strengthAreas),
      gapAreas: j.str(result.gapAreas),
      keywordsToHighlight: j.str(result.keywordsToHighlight),
    },
  })

  await prisma.candidateAssessment.upsert({
    where: { jobTargetId: jobId },
    update: {
      overallScore: result.overallScore,
      technicalFit: result.technicalFit,
      culturalFit: result.culturalFit,
      experienceFit: result.experienceFit,
      strengthSummary: result.strengthSummary,
      gapSummary: result.gapSummary,
      recommendedFocusAreas: j.str(result.recommendedFocusAreas),
      studyPlanSuggestions: j.str(result.studyPlanSuggestions),
    },
    create: {
      jobTargetId: jobId,
      userId,
      overallScore: result.overallScore,
      technicalFit: result.technicalFit,
      culturalFit: result.culturalFit,
      experienceFit: result.experienceFit,
      strengthSummary: result.strengthSummary,
      gapSummary: result.gapSummary,
      recommendedFocusAreas: j.str(result.recommendedFocusAreas),
      studyPlanSuggestions: j.str(result.studyPlanSuggestions),
    },
  })

  // This analysis runs detached from the request that triggered it, so the user has likely
  // navigated away by the time it lands — exactly the case push notifications exist for.
  await notifyJobAnalysisReady(userId, job.title, jobId).catch(() => { /* push is best-effort */ })
}
