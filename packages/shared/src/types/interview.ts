export type InterviewerRole =
  | 'hr'              // HR recruiter
  | 'hiring_manager'  // 用人部门主管
  | 'technical_lead'  // 技术负责人
  | 'domain_expert'   // 专业领域专家
  | 'ceo_founder'     // CEO/创始人/老板
  | 'team_member'     // 未来同事

export type InterviewRound =
  | 'phone_screen'    // 电话筛选
  | 'technical'       // 技术面试
  | 'behavioral'      // 行为面试
  | 'case_study'      // 案例研究
  | 'final'           // 最终决策面试

export interface VirtualInterviewer {
  role: InterviewerRole
  name: string
  personality: string       // "direct and technical" | "warm and exploratory" etc.
  focusAreas: string[]
  language: string
  avatarStyle?: string      // for UI rendering
}

export interface InterviewSession {
  id: string
  userId: string
  jobTargetId: string
  // Setup
  title: string
  rounds: InterviewRound[]
  interviewers: VirtualInterviewer[]
  language: string
  durationMinutesPerRound: number
  // State
  status: 'scheduled' | 'in_progress' | 'completed' | 'abandoned'
  currentRound: number
  currentInterviewerIndex: number
  // Results
  overallScore?: number           // 0-100
  roundScores?: RoundScore[]
  finalFeedback?: InterviewFeedback
  // Transcript
  transcript: ConversationTurn[]
  createdAt: Date
  completedAt?: Date
}

export interface ConversationTurn {
  id: string
  sessionId: string
  roundIndex: number
  speaker: 'interviewer' | 'candidate'
  interviewerRole?: InterviewerRole
  text: string
  audioUrl?: string
  durationSeconds?: number
  timestamp: Date
}

export interface RoundScore {
  round: InterviewRound
  score: number
  highlights: string[]
  improvements: string[]
}

export interface InterviewFeedback {
  overallScore: number
  strengths: FeedbackItem[]
  improvements: FeedbackItem[]
  missedOpportunities: string[]   // things user should have said but didn't
  timeManagement: TimeManagementFeedback
  languageFeedback: LanguageFeedback
  contentFeedback: ContentFeedback
  recommendation: 'strong_hire' | 'hire' | 'borderline' | 'no_hire'
  summaryText: string
}

export interface FeedbackItem {
  area: string
  detail: string
  example?: string    // quote from transcript
}

export interface TimeManagementFeedback {
  averageAnswerDuration: number
  tooShortAnswers: number
  tooLongAnswers: number
  recommendation: string
}

export interface LanguageFeedback {
  language: string
  fluencyScore: number
  vocabularyScore: number
  clarityScore: number
  suggestions: string[]
  notableErrors?: string[]
}

export interface ContentFeedback {
  relevanceScore: number
  specificityScore: number
  starMethodUsage: number     // 0-100, how well STAR method was used
  keywordsUsed: string[]
  missedKeywords: string[]
}
