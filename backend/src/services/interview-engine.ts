import { getAIProvider } from './ai'
import type { VirtualInterviewer, ConversationTurn, STARBreakdown } from '@interviewace/shared'
import { computeStarMethodUsage, computeTimeManagement, countSessionFillerWords } from '../lib/interview-metrics'

const INTERVIEWER_PERSONAS: Record<string, string> = {
  hr: `You are an HR recruiter conducting an initial interview. You focus on:
- Cultural fit and company values alignment
- Motivation and career goals
- Salary expectations and availability
- General communication skills
- Red flags in employment history
Be professional but warm. Ask follow-up questions.`,

  hiring_manager: `You are the hiring manager (department head) for this position. You focus on:
- Relevant work experience and achievements
- Team fit and leadership potential
- Problem-solving approach
- Understanding of role responsibilities
Be direct and results-oriented.`,

  technical_lead: `You are the technical lead. You focus on:
- Deep technical knowledge and skills
- Coding/system design abilities (if applicable)
- How they approach technical challenges
- Learning ability and staying current
Be precise and technically rigorous.`,

  domain_expert: `You are a domain expert in this field. You focus on:
- Industry knowledge and trends
- Specific domain expertise
- Professional network and reputation
- Thought leadership potential
Be highly specialized and probe deep expertise.`,

  ceo_founder: `You are the CEO/founder conducting a final interview. You focus on:
- Long-term vision alignment
- Leadership and entrepreneurial mindset
- Big-picture thinking
- Company culture embodiment
Be strategic and visionary, ask unexpected questions.`,
}

export interface InterviewTurn {
  interviewer: VirtualInterviewer
  question: string
  context?: string
}

const AGENDA_LABELS: Record<string, string> = {
  self_intro: 'Self Introduction (candidate introduces themselves)',
  career_review: 'Career History Review (walk through work experience)',
  behavioral: 'Behavioral Questions using STAR method',
  technical: 'Technical Assessment (skills and knowledge)',
  case_study: 'Case Study Discussion',
  situational: 'Situational / Hypothetical Questions',
  stress: 'Stress Interview Questions (challenging/pressure)',
  qa: 'Q&A — candidate may ask questions',
  salary: 'Salary and Compensation Discussion',
}

export async function generateInterviewerQuestion(params: {
  interviewer: VirtualInterviewer
  jobTitle: string
  companyName: string
  jobDescription: string
  candidateProfile: string
  transcript: ConversationTurn[]
  roundType: string
  language: string
  isFirstQuestion: boolean
  agenda?: string[]
  durationMinutes?: number
}): Promise<string> {
  const ai = getAIProvider()
  const persona = INTERVIEWER_PERSONAS[params.interviewer.role] || INTERVIEWER_PERSONAS.hr

  const langMap: Record<string, string> = {
    en: 'Conduct the interview in English.',
    de: 'Führe das Interview auf Deutsch.',
    zh: '用中文进行面试。',
  }

  const recentTranscript = params.transcript
    .slice(-6)
    .map(t => `${t.speaker === 'interviewer' ? params.interviewer.name : 'Candidate'}: ${t.text}`)
    .join('\n')

  const agendaSection = params.agenda && params.agenda.length > 0
    ? `\nInterview agenda (follow this order):\n${params.agenda.map((a, i) => `  ${i + 1}. ${AGENDA_LABELS[a] || a}`).join('\n')}\n`
    : ''

  const durationNote = params.durationMinutes
    ? `Total interview duration: ${params.durationMinutes} minutes. Pace your questions accordingly.`
    : ''

  const systemPrompt = `${persona}

Your name is ${params.interviewer.name}.
You are interviewing for: ${params.jobTitle} at ${params.companyName}
Job focus: ${params.jobDescription.slice(0, 300)}
Round type: ${params.roundType}
${agendaSection}${durationNote}

${langMap[params.language] || langMap.en}

IMPORTANT: Ask ONE question at a time. Be natural and conversational.
${params.isFirstQuestion ? 'Start with a brief introduction of yourself and then ask your first question.' : 'Based on the conversation so far, ask a relevant follow-up or new question.'}`

  const userPrompt = params.isFirstQuestion
    ? `Candidate profile summary: ${params.candidateProfile.slice(0, 400)}
Start the interview now.`
    : `Recent conversation:
${recentTranscript}

Ask your next question.`

  return ai.complete({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0.8,
    maxTokens: 500,
  })
}

interface LLMEvaluation {
  overallScore: number
  strengths: Array<{ area: string; detail: string; example?: string }>
  improvements: Array<{ area: string; detail: string; example?: string }>
  missedOpportunities: string[]
  timeManagementRecommendation: string
  languageFeedback: { fluencyScore: number; vocabularyScore: number; clarityScore: number; suggestions: string[] }
  contentFeedback: { relevanceScore: number; specificityScore: number; starBreakdown: STARBreakdown; keywordsUsed: string[]; missedKeywords: string[] }
  recommendation: string
  summaryText: string
}

export async function evaluateInterviewSession(params: {
  transcript: ConversationTurn[]
  jobTitle: string
  companyName: string
  candidateProfile: string
  language: string
}): Promise<{
  overallScore: number
  strengths: Array<{ area: string; detail: string; example?: string }>
  improvements: Array<{ area: string; detail: string; example?: string }>
  missedOpportunities: string[]
  timeManagement: { averageAnswerDuration: number; tooShortAnswers: number; tooLongAnswers: number; recommendation: string }
  languageFeedback: { language: string; fluencyScore: number; vocabularyScore: number; clarityScore: number; suggestions: string[] }
  contentFeedback: { relevanceScore: number; specificityScore: number; starMethodUsage: number; starBreakdown: STARBreakdown; fillerWordCount: number; keywordsUsed: string[]; missedKeywords: string[] }
  recommendation: string
  summaryText: string
}> {
  const ai = getAIProvider()

  const fullTranscript = params.transcript
    .map(t => `[${t.speaker.toUpperCase()}]: ${t.text}`)
    .join('\n')

  const langMap: Record<string, string> = {
    en: 'Provide feedback in English.',
    de: 'Gib das Feedback auf Deutsch.',
    zh: '请用中文提供反馈。',
  }

  // Note what this prompt deliberately does NOT ask for: exact answer timing (we have the real
  // timestamps — see computeTimeManagement below) and a single starMethodUsage number (derived
  // from the boolean rubric below instead of guessed directly). See
  // docs/02-COMPETITOR-ALGORITHM-RESEARCH.md §3b/3c for why.
  const prompt = `You are an expert interview coach trained in structured behavioral interviewing.
Analyze this interview and provide detailed feedback.

ROLE: ${params.jobTitle} at ${params.companyName}
CANDIDATE PROFILE: ${params.candidateProfile.slice(0, 500)}

INTERVIEW TRANSCRIPT:
${fullTranscript.slice(0, 8000)}

${langMap[params.language] || langMap.en}

For each behavioral answer, judge the STAR rubric strictly: "present" means the component is there
at all; the second flag (specific/clear/ownContribution/quantified) only counts if it clears a
meaningfully higher bar (e.g. "quantified" requires an actual number or measurable outcome, not
just "it went well").

Provide analysis as JSON with EXACTLY this structure:
{
  "overallScore": <0-100>,
  "strengths": [{"area": "string", "detail": "string", "example": "quote from transcript"}],
  "improvements": [{"area": "string", "detail": "string", "example": "quote from transcript"}],
  "missedOpportunities": ["things candidate should have mentioned but didn't"],
  "timeManagementRecommendation": "<1-2 sentence advice about answer pacing>",
  "languageFeedback": {
    "fluencyScore": <0-100>,
    "vocabularyScore": <0-100>,
    "clarityScore": <0-100>,
    "suggestions": ["string"]
  },
  "contentFeedback": {
    "relevanceScore": <0-100>,
    "specificityScore": <0-100>,
    "starBreakdown": {
      "situation": {"present": <bool>, "specific": <bool>},
      "task": {"present": <bool>, "clear": <bool>},
      "action": {"present": <bool>, "ownContribution": <bool>},
      "result": {"present": <bool>, "quantified": <bool>}
    },
    "keywordsUsed": ["string"],
    "missedKeywords": ["string"]
  },
  "recommendation": "strong_hire|hire|borderline|no_hire",
  "summaryText": "<2-3 paragraph overall assessment>"
}

Return ONLY the JSON.`

  const response = await ai.complete({
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.3,
    maxTokens: 3000,
  })

  const cleaned = response.replace(/```json\n?|\n?```/g, '').trim()
  const llm: LLMEvaluation = JSON.parse(cleaned)

  const timeManagement = computeTimeManagement(params.transcript)
  const fillerWordCount = countSessionFillerWords(params.transcript, params.language)
  const starMethodUsage = computeStarMethodUsage(llm.contentFeedback.starBreakdown)

  return {
    overallScore: llm.overallScore,
    strengths: llm.strengths,
    improvements: llm.improvements,
    missedOpportunities: llm.missedOpportunities,
    timeManagement: { ...timeManagement, recommendation: llm.timeManagementRecommendation },
    languageFeedback: { language: params.language, ...llm.languageFeedback },
    contentFeedback: { ...llm.contentFeedback, starMethodUsage, fillerWordCount },
    recommendation: llm.recommendation,
    summaryText: llm.summaryText,
  }
}
