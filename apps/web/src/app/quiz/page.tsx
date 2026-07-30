'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Sidebar } from '@/components/ui/Sidebar'
import { AuthGuard } from '@/components/ui/AuthGuard'
import { quizApi, jobsApi } from '@/lib/api'
import { useAuthStore } from '@/lib/store'
import { BookOpen, Play, ChevronRight, ChevronDown, CheckCircle, XCircle, RotateCcw } from 'lucide-react'

type Question = {
  id: string
  question: string
  category: string
  priority: string
  difficulty: string
  sequenceNumber?: number
  sampleAnswer?: string
  tips?: string[]
}

type QuizMode = 'browse' | 'quiz'

export default function QuizPage() {
  return <AuthGuard><QuizContent /></AuthGuard>
}

function QuizContent() {
  const searchParams = useSearchParams()
  const preselectedJobId = searchParams.get('jobId') || ''
  const { user } = useAuthStore()
  const isPro = user?.subscriptionTier !== 'free'
  const [questions, setQuestions] = useState<Question[]>([])
  const [total, setTotal] = useState(0)
  const [jobs, setJobs] = useState<Array<{ id: string; title: string; companyName: string }>>([])
  const [selectedJob, setSelectedJob] = useState<string>(preselectedJobId)
  const [mode, setMode] = useState<QuizMode>('browse')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [currentSession, setCurrentSession] = useState<{ id: string; questionIds: string[] } | null>(null)
  const [quizIndex, setQuizIndex] = useState(0)
  const [showAnswer, setShowAnswer] = useState(false)
  const [answers, setAnswers] = useState<Record<string, { text: string; score?: number; feedback?: string }>>({})
  const [userInput, setUserInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [quizMode, setQuizMode] = useState<'random' | 'sequential'>('random')

  useEffect(() => {
    jobsApi.list().then(r => setJobs(r.data as typeof jobs)).catch(() => {})
    loadQuestions()
  }, [selectedJob])

  const loadQuestions = async () => {
    try {
      const params: Record<string, string> = { limit: '50' }
      if (selectedJob) params.jobTargetId = selectedJob
      const res = await quizApi.getQuestions(params)
      setQuestions(res.data.questions)
      setTotal(res.data.total)
    } catch { /* ignore */ }
  }

  const startQuiz = async () => {
    try {
      setLoading(true)
      const res = await quizApi.startSession({ jobTargetId: selectedJob || undefined, mode: quizMode, count: isPro ? 20 : 10 })
      setCurrentSession(res.data)
      setMode('quiz')
      setQuizIndex(0)
      setAnswers({})
      setShowAnswer(false)
    } catch { /* ignore */ } finally { setLoading(false) }
  }

  const currentQ = currentSession
    ? questions.find(q => q.id === currentSession.questionIds[quizIndex])
    : null

  const submitAnswer = async () => {
    if (!currentQ || !currentSession || !userInput.trim()) return
    setLoading(true)
    try {
      const res = await quizApi.submitAnswer(currentSession.id, {
        questionId: currentQ.id,
        userAnswer: userInput,
        timeSpentSeconds: 60,
      })
      setAnswers(prev => ({
        ...prev,
        [currentQ.id]: { text: userInput, score: res.data.answer.aiScore, feedback: res.data.answer.aiFeedback },
      }))
      setShowAnswer(true)
    } catch { /* ignore */ } finally { setLoading(false) }
  }

  const priorityColors: Record<string, string> = {
    critical: 'bg-red-100 text-red-700',
    high: 'bg-orange-100 text-orange-700',
    medium: 'bg-yellow-100 text-yellow-700',
    low: 'bg-gray-100 text-gray-600',
  }

  if (mode === 'quiz' && currentSession && currentQ) {
    const answer = answers[currentQ.id]
    return (
      <div className="flex min-h-screen">
        <Sidebar />
        <main className="flex-1 p-8">
          <div className="max-w-2xl mx-auto">
            <div className="flex items-center justify-between mb-6">
              <h1 className="text-xl font-bold">Quiz Mode</h1>
              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-500">
                  {quizIndex + 1} / {currentSession.questionIds.length}
                </span>
                <button onClick={() => setMode('browse')} className="btn-secondary text-sm">Exit Quiz</button>
              </div>
            </div>

            <div className="w-full bg-gray-200 rounded-full h-1.5 mb-6">
              <div
                className="bg-primary-500 h-1.5 rounded-full transition-all"
                style={{ width: `${((quizIndex + 1) / currentSession.questionIds.length) * 100}%` }}
              />
            </div>

            <div className="card mb-4">
              <div className="flex items-center gap-2 mb-4">
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${priorityColors[currentQ.priority] || priorityColors.medium}`}>
                  {currentQ.priority}
                </span>
                <span className="text-xs text-gray-400 capitalize">{currentQ.category}</span>
              </div>
              <h2 className="text-lg font-medium text-gray-900 leading-relaxed">{currentQ.question}</h2>
            </div>

            {!answer ? (
              <div className="card">
                <textarea
                  value={userInput}
                  onChange={e => setUserInput(e.target.value)}
                  placeholder="Type your answer here..."
                  rows={6}
                  className="input resize-none mb-4"
                />
                <div className="flex gap-3">
                  <button onClick={submitAnswer} disabled={loading || !userInput.trim()} className="btn-primary">
                    {loading ? 'Evaluating...' : 'Submit & Evaluate'}
                  </button>
                  <button onClick={() => setShowAnswer(!showAnswer)} className="btn-secondary">
                    {showAnswer ? 'Hide' : 'Show'} Sample Answer
                  </button>
                </div>
                {showAnswer && (
                  <div className="mt-4 p-4 bg-blue-50 border border-blue-100 rounded-xl text-sm text-gray-700">
                    <p className="font-medium text-blue-800 mb-2">Sample Answer:</p>
                    {currentQ.sampleAnswer}
                  </div>
                )}
              </div>
            ) : (
              <div className="card space-y-4">
                <div className="flex items-center gap-3">
                  {answer.score && answer.score >= 7
                    ? <CheckCircle className="text-green-500" />
                    : <XCircle className="text-orange-500" />}
                  <span className="font-semibold text-lg">Score: {answer.score}/10</span>
                </div>
                <p className="text-gray-700 text-sm bg-gray-50 p-3 rounded-xl">{answer.feedback}</p>
                <div className="p-4 bg-blue-50 border border-blue-100 rounded-xl text-sm">
                  <p className="font-medium text-blue-800 mb-2">Sample Answer:</p>
                  <p className="text-gray-700">{currentQ.sampleAnswer}</p>
                </div>
                <button
                  onClick={() => {
                    if (quizIndex < currentSession.questionIds.length - 1) {
                      setQuizIndex(i => i + 1)
                      setShowAnswer(false)
                      setUserInput('')
                    } else {
                      setMode('browse')
                    }
                  }}
                  className="btn-primary w-full"
                >
                  {quizIndex < currentSession.questionIds.length - 1 ? 'Next Question →' : 'Finish Quiz'}
                </button>
              </div>
            )}
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 p-8">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <BookOpen size={24} /> Interview Quiz
              </h1>
              <p className="text-gray-500 text-sm mt-1">
                {total} questions available {!isPro && '(Free: 100 limit)'}
              </p>
            </div>
            <div className="flex gap-3">
              <select
                value={selectedJob}
                onChange={e => setSelectedJob(e.target.value)}
                className="input w-auto text-sm"
              >
                <option value="">All Jobs</option>
                {jobs.map(j => (
                  <option key={j.id} value={j.id}>{j.title} @ {j.companyName}</option>
                ))}
              </select>
              <select value={quizMode} onChange={e => setQuizMode(e.target.value as 'random' | 'sequential')} className="input w-auto text-sm">
                <option value="random">Random</option>
                <option value="sequential">Sequential (1→{total})</option>
              </select>
              <button onClick={startQuiz} disabled={loading} className="btn-primary flex items-center gap-2">
                <Play size={16} /> Start Quiz
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {questions.map(q => (
              <div key={q.id} className="card py-4">
                <div className="flex items-start justify-between cursor-pointer" onClick={() => setExpandedId(expandedId === q.id ? null : q.id)}>
                  <div className="flex-1 pr-4">
                    <div className="flex items-center gap-2 mb-1.5">
                      {q.sequenceNumber && <span className="text-xs text-gray-400 font-mono">#{q.sequenceNumber}</span>}
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${priorityColors[q.priority] || priorityColors.medium}`}>
                        {q.priority}
                      </span>
                      <span className="text-xs text-gray-400 capitalize">{q.category}</span>
                      <span className="text-xs text-gray-400 capitalize">· {q.difficulty}</span>
                    </div>
                    <p className="text-sm font-medium text-gray-800">{q.question}</p>
                  </div>
                  {expandedId === q.id ? <ChevronDown size={18} className="text-gray-400 flex-shrink-0" /> : <ChevronRight size={18} className="text-gray-400 flex-shrink-0" />}
                </div>

                {expandedId === q.id && (
                  <AnswerReveal questionId={q.id} />
                )}
              </div>
            ))}
          </div>

          {!isPro && (
            <div className="text-center mt-8 p-6 bg-gradient-to-r from-primary-50 to-purple-50 rounded-2xl border border-primary-100">
              <p className="font-semibold text-gray-800">Want all {total}+ questions?</p>
              <p className="text-sm text-gray-500 mt-1 mb-4">Upgrade to Pro to unlock the full question bank</p>
              <a href="/upgrade" className="btn-primary">Upgrade to Pro →</a>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

function AnswerReveal({ questionId }: { questionId: string }) {
  const [data, setData] = useState<Question | null>(null)
  const [visible, setVisible] = useState(false)
  const [loading, setLoading] = useState(false)

  const load = async () => {
    if (data) { setVisible(v => !v); return }
    setLoading(true)
    try {
      const res = await quizApi.getQuestion(questionId)
      setData(res.data)
      setVisible(true)
    } catch { /* ignore */ } finally { setLoading(false) }
  }

  return (
    <div className="mt-3 pt-3 border-t border-gray-100">
      <button onClick={load} disabled={loading} className="text-sm text-primary-600 font-medium hover:underline flex items-center gap-1">
        {loading ? 'Loading...' : visible ? '▲ Hide Answer' : '▼ Show Sample Answer'}
      </button>
      {visible && data && (
        <div className="mt-2 space-y-2">
          <div className="p-3 bg-blue-50 rounded-xl text-sm text-gray-700">{data.sampleAnswer}</div>
          {data.tips && data.tips.length > 0 && (
            <div className="p-3 bg-green-50 rounded-xl">
              <p className="text-xs font-semibold text-green-800 mb-1">Tips:</p>
              <ul className="space-y-0.5">
                {data.tips.map((tip, i) => <li key={i} className="text-xs text-gray-700">• {tip}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
