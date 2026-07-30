import type { FastifyInstance } from 'fastify'
import pdfParse from 'pdf-parse'
import { z } from 'zod'
import { prisma } from '../db/prisma'
import { requireAuth } from '../middleware/auth'
import { extractProfileFromSocialUrl } from '../services/scraper'
import { getAIProvider } from '../services/ai'
import { j, parseUserProfile } from '../lib/json'
import { withTimeout } from '../lib/timeout'

const MAX_RESUME_PDF_BYTES = 10 * 1024 * 1024 // matches the app-wide multipart limit in index.ts

// Shared by the paste-text and PDF-upload resume endpoints so the AI parsing + persistence
// logic only lives in one place.
async function parseAndSaveResume(userId: string, resumeText: string) {
  const ai = getAIProvider()

  let parsed = { skills: [] as string[], experience: [] as unknown[], education: [] as unknown[], languages: [] as string[] }
  try {
    const response = await withTimeout(
      ai.complete({
        messages: [{
          role: 'user',
          content: `Parse this resume and extract structured information.\n\nRESUME:\n${resumeText.slice(0, 8000)}\n\nReturn JSON:\n{"skills":["skill1",...],"experience":[{"title":"","company":"","startDate":"","endDate":"","description":"","skills":[]}],"education":[{"degree":"","institution":"","field":"","graduationYear":""}],"languages":["English",...]}\n\nReturn ONLY the JSON.`,
        }],
        temperature: 0.1,
      }),
      25000
    )
    const cleaned = response.replace(/```json\n?|\n?```/g, '').trim()
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start !== -1 && end !== -1) parsed = JSON.parse(cleaned.slice(start, end + 1))
  } catch { /* use defaults on AI failure */ }

  const profile = await prisma.userProfile.upsert({
    where: { userId },
    update: {
      resumeText,
      parsedSkills: j.str(parsed.skills),
      parsedExperience: j.str(parsed.experience),
      parsedEducation: j.str(parsed.education),
      parsedLanguages: j.str(parsed.languages),
    },
    create: {
      userId,
      resumeText,
      parsedSkills: j.str(parsed.skills),
      parsedExperience: j.str(parsed.experience),
      parsedEducation: j.str(parsed.education),
      parsedLanguages: j.str(parsed.languages),
    },
  })

  return { profile: parseUserProfile(profile as unknown as Record<string, unknown>), parsed }
}

export async function profileRoutes(app: FastifyInstance) {
  app.get('/api/profile', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const profile = await prisma.userProfile.findUnique({ where: { userId } })
    return reply.send(profile ? parseUserProfile(profile as unknown as Record<string, unknown>) : null)
  })

  app.put('/api/profile', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const body = request.body as Record<string, unknown>

    const safeBody: Record<string, unknown> = {}
    const stringFields = ['linkedinUrl', 'xingUrl', 'facebookUrl', 'personalWebsiteUrl', 'resumeText']
    const jsonFields = ['parsedSkills', 'parsedExperience', 'parsedEducation', 'parsedLanguages']

    for (const k of stringFields) if (body[k] !== undefined) safeBody[k] = body[k]
    for (const k of jsonFields) if (body[k] !== undefined) safeBody[k] = j.str(body[k])

    const profile = await prisma.userProfile.upsert({
      where: { userId },
      update: safeBody,
      create: { userId, ...safeBody },
    })
    return reply.send(parseUserProfile(profile as unknown as Record<string, unknown>))
  })

  app.post('/api/profile/resume', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { resumeText } = request.body as { resumeText: string }
    if (!resumeText?.trim()) return reply.status(400).send({ error: 'Resume text required' })

    const result = await parseAndSaveResume(userId, resumeText)
    return reply.send(result)
  })

  app.post('/api/profile/resume/upload', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }

    const file = await request.file()
    if (!file) return reply.status(400).send({ error: 'No file uploaded' })
    if (file.mimetype !== 'application/pdf') {
      return reply.status(400).send({ error: 'Only PDF files are supported. Please paste your resume text instead.' })
    }

    const buffer = await file.toBuffer()
    if (buffer.byteLength > MAX_RESUME_PDF_BYTES) {
      return reply.status(413).send({ error: 'File too large (max 10MB).' })
    }

    let resumeText: string
    try {
      const parsed = await pdfParse(buffer)
      resumeText = parsed.text.trim()
    } catch {
      return reply.status(422).send({ error: 'Could not read this PDF. It may be scanned/image-only or corrupted.' })
    }
    if (!resumeText) {
      return reply.status(422).send({ error: 'No extractable text found in this PDF. It may be scanned/image-only.' })
    }

    const result = await parseAndSaveResume(userId, resumeText)
    return reply.send(result)
  })

  app.post('/api/profile/import-url', { preHandler: [requireAuth] }, async (request, reply) => {
    const { userId } = request.user as { userId: string }
    const { url } = z.object({ url: z.string().url() }).parse(request.body)

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { language: true } })
    let extracted = { name: '', summary: '', skills: [] as string[], experience: '', education: '' }
    try {
      extracted = await withTimeout(extractProfileFromSocialUrl(url, user?.language || 'en'), 20000)
    } catch {
      return reply.status(408).send({ error: 'Could not read the URL. It may be protected or blocked.' })
    }

    const resumeText = [extracted.summary, extracted.experience, extracted.education].filter(Boolean).join('\n\n')
    const profile = await prisma.userProfile.upsert({
      where: { userId },
      update: { resumeText, parsedSkills: j.str(extracted.skills) },
      create: { userId, resumeText, parsedSkills: j.str(extracted.skills) },
    })

    return reply.send({ profile: parseUserProfile(profile as unknown as Record<string, unknown>), extracted })
  })
}
