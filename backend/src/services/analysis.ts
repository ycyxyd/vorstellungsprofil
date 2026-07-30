import { getAIProvider } from './ai'
import { cosineSimilarity, keywordCoverage } from '../lib/similarity'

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

  // Deterministic base score: embedding cosine similarity blended with rule-based keyword
  // coverage against the job's stated requirements. The LLM only writes narrative on top of
  // these computed facts — it no longer invents the headline score itself. See
  // docs/02-COMPETITOR-ALGORITHM-RESEARCH.md §3a for the rationale.
  const jobText = [input.jobTitle, input.jobDescription, input.jobRequirements.join(', ')]
    .filter(Boolean)
    .join('\n')
  const [profileEmbedding, jobEmbedding] = await Promise.all([
    ai.embed(input.profileText),
    ai.embed(jobText),
  ])
  const semanticScore = Math.round(Math.max(0, cosineSimilarity(profileEmbedding, jobEmbedding)) * 100)
  const coverage = keywordCoverage(input.jobRequirements, input.profileText)
  // With no stated requirements, keyword coverage has nothing to measure — fall back to the
  // semantic score alone rather than letting an empty-list ratio of 0 drag the score down.
  const overallScore = input.jobRequirements.length > 0
    ? Math.round(semanticScore * 0.6 + coverage.ratio * 100 * 0.4)
    : semanticScore

  const prompt = `You are an expert career coach and talent acquisition specialist.

Analyze this candidate's profile against the job requirements and provide a detailed assessment.
A separate deterministic system has already computed the overall match score and the requirement
coverage below — use them as ground truth, do not recompute or contradict them.

CANDIDATE PROFILE:
${input.profileText}

JOB: ${input.jobTitle} at ${input.companyName}
DESCRIPTION: ${input.jobDescription}
REQUIREMENTS: ${input.jobRequirements.join(', ')}
${input.companyDescription ? `COMPANY: ${input.companyDescription}` : ''}

COMPUTED OVERALL MATCH SCORE: ${overallScore}/100
REQUIREMENTS THE CANDIDATE'S PROFILE ALREADY COVERS: ${coverage.matched.join(', ') || 'none detected'}
REQUIREMENTS THE CANDIDATE'S PROFILE DOES NOT COVER: ${coverage.missing.join(', ') || 'none'}

Provide your analysis as a JSON object with EXACTLY this structure:
{
  "technicalFit": <0-100>,
  "culturalFit": <0-100>,
  "experienceFit": <0-100>,
  "strengthSummary": "<2-3 sentence summary of strengths>",
  "gapSummary": "<2-3 sentence summary of gaps, referencing the uncovered requirements above>",
  "strengthAreas": ["<strength 1>", "<strength 2>", ...],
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

  let llmResult: Pick<AnalysisResult,
    'technicalFit' | 'culturalFit' | 'experienceFit' | 'strengthSummary' | 'gapSummary' |
    'strengthAreas' | 'recommendedFocusAreas' | 'studyPlanSuggestions'>
  try {
    const cleaned = response.replace(/```json\n?|\n?```/g, '').trim()
    llmResult = JSON.parse(cleaned)
  } catch {
    throw new Error('Failed to parse AI analysis response')
  }

  return {
    ...llmResult,
    overallScore,
    gapAreas: coverage.missing,
    keywordsToHighlight: coverage.matched,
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
