'use client'

import { useEffect, useState, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { interviewApi } from '@/lib/api'
import { Sidebar } from '@/components/ui/Sidebar'
import { Send, CheckSquare, Star } from 'lucide-react'

type Turn = { id: string; speaker: 'interviewer' | 'candidate'; text: string; interviewerRole?: string }
type Feedback = {
  overallScore: number
  strengths: Array<{ area: string; detail: string }>
  improvements: Array<{ area: string; detail: string }>
  missedOpportunities: string[]
  summaryText: string
  recommendation: string
  languageFeedback: { fluencyScore: number; vocabularyScore: number; clarityScore: number; suggestions: string[] }
  contentFeedback: {
    relevanceScore: number; specificityScore: number; starMethodUsage: number; missedKeywords: string[]
    fillerWordCount: number
    starBreakdown: {
      situation: { present: boolean; specific: boolean }
      task: { present: boolean; clear: boolean }
      action: { present: boolean; ownContribution: boolean }
      result: { present: boolean; quantified: boolean }
    }
  }
}
type Session = {
  id: string; title: string; status: string; transcript: Turn[]
  interviewers: Array<{ role: string; name: string }>; rounds: string[]
  finalFeedback?: Feedback; overallScore?: number; jobTarget: { title: string; companyName: string }
}

export default function InterviewSessionPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [session, setSession] = useState<Session | null>(null)
  const [userText, setUserText] = useState('')
  const [loading, setLoading] = useState(false)
  const [phase, setPhase] = useState<'chat' | 'results'>('chat')
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    interviewApi.get(id).then(r => {
      setSession(r.data as Session)
      if ((r.data as Session).status === 'completed') setPhase('results')
    })
  }, [id])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [session?.transcript])

  const fetchNext = async () => {
    setLoading(true)
    try {
      const res = await interviewApi.next(id)
      setSession(prev => prev ? { ...prev, transcript: [...prev.transcript, res.data.turn] } : prev)
    } catch { /* ignore */ } finally { setLoading(false) }
  }

  const sendResponse = async () => {
    if (!userText.trim()) return
    setLoading(true)
    const text = userText
    setUserText('')
    try {
      const res = await interviewApi.respond(id, text)
      setSession(prev => prev ? { ...prev, transcript: [...prev.transcript, res.data.turn] } : prev)
      await new Promise(r => setTimeout(r, 1000))
      const next = await interviewApi.next(id)
      setSession(prev => prev ? { ...prev, transcript: [...prev.transcript, next.data.turn] } : prev)
    } catch { /* ignore */ } finally { setLoading(false) }
  }

  const completeInterview = async () => {
    setLoading(true)
    try {
      const res = await interviewApi.complete(id)
      setSession(res.data.session as Session)
      setPhase('results')
    } catch { /* ignore */ } finally { setLoading(false) }
  }

  if (!session) return <div className="flex min-h-screen"><Sidebar /><main className="flex-1 flex items-center justify-center"><div className="text-gray-400">Loading...</div></main></div>

  const scoreGrade = (s: number) => s >= 85 ? 'A' : s >= 70 ? 'B' : s >= 55 ? 'C' : 'D'

  if (phase === 'results' && session.finalFeedback) {
    const fb = session.finalFeedback
    return (
      <div className="flex min-h-screen">
        <Sidebar />
        <main className="flex-1 p-8 overflow-y-auto">
          <div className="max-w-3xl mx-auto">
            <div className="text-center mb-8">
              <div className={`inline-flex items-center justify-center w-24 h-24 rounded-full text-4xl font-extrabold mb-4 ${
                fb.overallScore >= 80 ? 'bg-green-100 text-green-700' :
                fb.overallScore >= 60 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'
              }`}>
                {scoreGrade(fb.overallScore)}
              </div>
              <h1 className="text-3xl font-bold text-gray-900">{fb.overallScore}/100</h1>
              <p className="text-gray-500 mt-1 capitalize">{fb.recommendation.replace('_', ' ')}</p>
              {/* The recommendation labels mirror real hiring-panel vocabulary, so state plainly
                  that this is practice feedback — users should not read it as a real employer's
                  verdict on their employability. */}
              <p className="text-xs text-gray-400 mt-3 max-w-md mx-auto">
                This is AI practice feedback to help you prepare — not an assessment by a real
                employer, and not a prediction of any hiring outcome.
              </p>
            </div>

            <div className="card mb-4">
              <h2 className="font-bold text-lg mb-2">Overall Assessment</h2>
              <p className="text-gray-700 leading-relaxed whitespace-pre-line">{fb.summaryText}</p>
            </div>

            <div className="grid md:grid-cols-2 gap-4 mb-4">
              <div className="card">
                <h2 className="font-bold text-green-700 mb-3">✓ Strengths</h2>
                <ul className="space-y-2">
                  {fb.strengths.map((s, i) => (
                    <li key={i}>
                      <p className="font-medium text-sm text-gray-800">{s.area}</p>
                      <p className="text-xs text-gray-500">{s.detail}</p>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="card">
                <h2 className="font-bold text-orange-700 mb-3">↑ To Improve</h2>
                <ul className="space-y-2">
                  {fb.improvements.map((s, i) => (
                    <li key={i}>
                      <p className="font-medium text-sm text-gray-800">{s.area}</p>
                      <p className="text-xs text-gray-500">{s.detail}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {fb.missedOpportunities.length > 0 && (
              <div className="card mb-4 border-amber-200 bg-amber-50">
                <h2 className="font-bold text-amber-800 mb-2">Missed Opportunities</h2>
                <ul className="space-y-1">
                  {fb.missedOpportunities.map((m, i) => <li key={i} className="text-sm text-amber-700">• {m}</li>)}
                </ul>
              </div>
            )}

            <div className="grid md:grid-cols-3 gap-4 mb-4">
              <MiniScore label="Fluency" value={fb.languageFeedback.fluencyScore} />
              <MiniScore label="Relevance" value={fb.contentFeedback.relevanceScore} />
              <MiniScore label="STAR Method" value={fb.contentFeedback.starMethodUsage} />
            </div>

            <div className="card mb-6">
              <h2 className="font-bold text-lg mb-3 flex items-center gap-2"><Star size={18} /> STAR Method Breakdown</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <StarCheck label="Situation" sub="Specific context" checks={[fb.contentFeedback.starBreakdown.situation.present, fb.contentFeedback.starBreakdown.situation.specific]} />
                <StarCheck label="Task" sub="Clear objective" checks={[fb.contentFeedback.starBreakdown.task.present, fb.contentFeedback.starBreakdown.task.clear]} />
                <StarCheck label="Action" sub="Your contribution" checks={[fb.contentFeedback.starBreakdown.action.present, fb.contentFeedback.starBreakdown.action.ownContribution]} />
                <StarCheck label="Result" sub="Quantified outcome" checks={[fb.contentFeedback.starBreakdown.result.present, fb.contentFeedback.starBreakdown.result.quantified]} />
              </div>
              {fb.contentFeedback.fillerWordCount > 0 && (
                <p className="text-xs text-gray-400 mt-4">
                  {fb.contentFeedback.fillerWordCount} filler word{fb.contentFeedback.fillerWordCount === 1 ? '' : 's'} detected across your answers (e.g. "um", "like", "basically").
                </p>
              )}
            </div>

            <div className="flex gap-3 justify-center">
              <button onClick={() => router.push('/interview')} className="btn-primary">
                Practice Again
              </button>
              <button onClick={() => router.push('/quiz')} className="btn-secondary">
                Study Questions
              </button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 flex flex-col">
        <div className="bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="font-bold text-gray-900">{session.title}</h1>
            <p className="text-sm text-gray-400">{session.jobTarget.title} @ {session.jobTarget.companyName}</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex -space-x-2">
              {session.interviewers.map(i => (
                <div key={i.role} className="w-8 h-8 rounded-full bg-primary-100 text-primary-700 text-xs font-bold flex items-center justify-center border-2 border-white" title={`${i.name} (${i.role})`}>
                  {i.name[0]}
                </div>
              ))}
            </div>
            {session.transcript.length === 0 ? (
              <button onClick={fetchNext} disabled={loading} className="btn-primary text-sm">
                Start Interview
              </button>
            ) : (
              <button onClick={completeInterview} disabled={loading} className="btn-secondary text-sm flex items-center gap-1">
                <CheckSquare size={16} /> Complete & Get Score
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {session.transcript.map(turn => (
            <div key={turn.id} className={`flex ${turn.speaker === 'candidate' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-2xl px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                turn.speaker === 'candidate'
                  ? 'bg-primary-600 text-white rounded-br-sm'
                  : 'bg-white border border-gray-100 shadow-sm text-gray-800 rounded-bl-sm'
              }`}>
                {turn.speaker === 'interviewer' && (
                  <p className="text-xs font-semibold text-gray-400 mb-1 capitalize">{turn.interviewerRole?.replace('_', ' ')}</p>
                )}
                {turn.text}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-gray-100 px-4 py-3 rounded-2xl rounded-bl-sm">
                <div className="flex gap-1">
                  <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" />
                  <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }} />
                  <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                </div>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {session.transcript.length > 0 && session.status !== 'completed' && (
          <div className="bg-white border-t border-gray-100 p-4">
            <div className="flex gap-3 max-w-3xl mx-auto">
              <textarea
                value={userText}
                onChange={e => setUserText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendResponse() } }}
                placeholder="Type your answer... (Enter to send)"
                rows={3}
                className="input flex-1 resize-none"
              />
              <button onClick={sendResponse} disabled={loading || !userText.trim()} className="btn-primary px-4">
                <Send size={18} />
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

function MiniScore({ label, value }: { label: string; value: number }) {
  return (
    <div className="card text-center">
      <div className="text-2xl font-bold text-gray-900">{value}</div>
      <div className="text-xs text-gray-400 mt-1">{label}</div>
      <div className="mt-2 h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${value >= 80 ? 'bg-green-400' : value >= 60 ? 'bg-yellow-400' : 'bg-red-400'}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}

function StarCheck({ label, sub, checks }: { label: string; sub: string; checks: [boolean, boolean] }) {
  return (
    <div className="bg-gray-50 rounded-xl p-3">
      <p className="font-semibold text-gray-800">{label}</p>
      <p className="text-xs text-gray-400 mb-2">{sub}</p>
      <div className="flex gap-1.5">
        {checks.map((present, i) => (
          <span key={i} className={`w-5 h-5 rounded-full flex items-center justify-center text-xs ${present ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-400'}`}>
            {present ? '✓' : '·'}
          </span>
        ))}
      </div>
    </div>
  )
}
