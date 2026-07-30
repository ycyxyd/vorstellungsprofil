export type QuestionCategory =
  | 'technical'      // 专业技术问题
  | 'behavioral'     // 行为面试问题 (STAR method)
  | 'motivational'   // 动机/职业规划
  | 'company'        // 公司/行业相关
  | 'hr_soft'        // HR软技能问题
  | 'situational'    // 情景假设问题
  | 'salary'         // 薪资谈判相关
  | 'culture'        // 文化契合度

export type QuestionPriority = 'critical' | 'high' | 'medium' | 'low'

export type QuestionDifficulty = 'easy' | 'medium' | 'hard'

export interface InterviewQuestion {
  id: string
  jobTargetId?: string    // null = generic question
  userId?: string         // null = shared question bank
  // Content
  question: string
  questionTranslations: Record<string, string>  // { en, de, zh }
  sampleAnswer: string
  sampleAnswerTranslations: Record<string, string>
  tips: string[]
  keywords: string[]
  // Classification
  category: QuestionCategory
  priority: QuestionPriority
  difficulty: QuestionDifficulty
  // Quiz tracking
  sequenceNumber?: number
  timesAnswered: number
  timesCorrect: number
  createdAt: Date
}

export interface QuizSession {
  id: string
  userId: string
  jobTargetId?: string
  mode: 'random' | 'sequential' | 'category' | 'weak_spots'
  totalQuestions: number
  answeredQuestions: number
  score: number
  questionIds: string[]
  currentIndex: number
  completedAt?: Date
  createdAt: Date
}

export interface QuizAnswer {
  sessionId: string
  questionId: string
  userAnswer: string
  aiScore: number         // 0-10
  aiFeedback: string
  timeSpentSeconds: number
  answeredAt: Date
}
