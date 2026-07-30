import { getAIProvider } from './ai'
import type { UserProfile } from '../db/prisma'

interface AnalysisInput {
  profileText: string
  jobTitle: string
  jobDescription: string
  jobRequirements: string[]
  companyName: string
  companyDescription?: string
  language?: string
}

interface AnalysisResult {
  overallScore: number
  technicalFit: number
  culturalFit: number
  experienceFit: number
  strengthSummary: string
  gapSummary: string
  strengthAreas: string[]
  gapAreas: string[]
  keywordsToHighlight: string[]
  recommendedFocusAreas: string[]
  studyPlanSuggestions: string[]
}

const LANG_INSTRUCTIONS: Record<string, string> = {
  en: 'Respond in English.',
  de: 'Antworte auf Deutsch.',
  zh: '请用中文回答。',
}

export async function analyzeProfileForJob(input: AnalysisInput): Promise<AnalysisResult> {
  const ai = getAIProvider()
  const langInstruction = LANG_INSTRUCTIONS[input.language || 'en'] || LANG_INSTRUCTIONS.en

  const prompt = `You are an expert career coach and talent acquisition specialist.

Analyze this candidate's profile against the job requirements and provide a detailed assessment.

CANDIDATE PROFILE:
${input.profileText}

JOB: ${input.jobTitle} at ${input.companyName}
DESCRIPTION: ${input.jobDescription}
REQUIREMENTS: ${input.jobRequirements.join(', ')}
${input.companyDescription ? `COMPANY: ${input.companyDescription}` : ''}

Provide your analysis as a JSON object with EXACTLY this structure:
{
  "overallScore": <0-100>,
  "technicalFit": <0-100>,
  "culturalFit": <0-100>,
  "experienceFit": <0-100>,
  "strengthSummary": "<2-3 sentence summary of strengths>",
  "gapSummary": "<2-3 sentence summary of gaps>",
  "strengthAreas": ["<strength 1>", "<strength 2>", ...],
  "gapAreas": ["<gap 1>", "<gap 2>", ...],
  "keywordsToHighlight": ["<keyword>", ...],
  "recommendedFocusAreas": ["<area>", ...],
  "studyPlanSuggestions": ["<suggestion>", ...]
}

${langInstruction}
Return ONLY the JSON object, no other text.`

  const response = await ai.complete({
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.3,
    maxTokens: 2000,
  })

  try {
    const cleaned = response.replace(/```json\n?|\n?```/g, '').trim()
    return JSON.parse(cleaned) as AnalysisResult
  } catch {
    throw new Error('Failed to parse AI analysis response')
  }
}

export async function generateInterviewQuestions(input: {
  jobTitle: string
  jobDescription: string
  requirements: string[]
  companyName: string
  language: string
  count: number
}): Promise<Array<{
  question: string
  sampleAnswer: string
  category: string
  priority: string
  difficulty: string
  tips: string[]
  keywords: string[]
}>> {
  const ai = getAIProvider()
  const langInstruction = LANG_INSTRUCTIONS[input.language] || LANG_INSTRUCTIONS.en

  const prompt = `You are an expert interviewer. Generate ${input.count} interview questions for this role.

ROLE: ${input.jobTitle} at ${input.companyName}
REQUIREMENTS: ${input.requirements.join(', ')}
DESCRIPTION: ${input.jobDescription.slice(0, 500)}

Generate questions covering these categories:
- technical (job-specific technical questions)
- behavioral (STAR method questions about past experience)
- motivational (why this role/company)
- situational (hypothetical scenarios)
- hr_soft (personality, teamwork, weaknesses)
- company (company/industry knowledge)

Return a JSON array with EXACTLY this structure per question:
[{
  "question": "<question text>",
  "sampleAnswer": "<detailed sample answer>",
  "category": "<category>",
  "priority": "critical|high|medium|low",
  "difficulty": "easy|medium|hard",
  "tips": ["<tip 1>", "<tip 2>"],
  "keywords": ["<keyword>"]
}]

${langInstruction}
Return ONLY the JSON array.`

  const response = await ai.complete({
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.7,
    maxTokens: 6000,
  })

  try {
    const cleaned = response.replace(/```json\n?|\n?```/g, '').trim()
    return JSON.parse(cleaned)
  } catch {
    throw new Error('Failed to parse questions response')
  }
}
