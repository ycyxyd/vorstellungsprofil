'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { Sidebar } from '@/components/ui/Sidebar'
import { AuthGuard } from '@/components/ui/AuthGuard'
import { PageLoader, LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useToast } from '@/components/ui/Toast'
import { jobsApi } from '@/lib/api'
import { ArrowLeft, BookOpen, Video, TrendingUp, Target, Zap, RefreshCw } from 'lucide-react'

type Assessment = {
  overallScore: number; technicalFit: number; culturalFit: number; experienceFit: number
  strengthSummary: string; gapSummary: string; recommendedFocusAreas: string[]; studyPlanSuggestions: string[]
}
type Job = {
  id: string; title: string; companyName: string; domain: string; description: string
  requirements: string[]; matchScore?: number; strengthAreas: string[]; gapAreas: string[]
  keywordsToHighlight: string[]; companyDescription?: string; companyCulture?: string
  assessment?: Assessment | null
}

export default function JobDetailPage() {
  return <AuthGuard><JobDetail /></AuthGuard>
}

function JobDetail() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { toast } = useToast()
  const [job, setJob] = useState<Job | null>(null)
  const [loading, setLoading] = useState(true)
  const [genLoading, setGenLoading] = useState(false)

  useEffect(() => {
    jobsApi.get(id)
      .then(r => setJob(r.data as Job))
      .catch(() => { toast('error', 'Job not found'); router.push('/jobs') })
      .finally(() => setLoading(false))
  }, [id])

  const generateQuestions = async () => {
    setGenLoading(true)
    try {
      await jobsApi.generateQuestions(id, 30)
      toast('success', '30 more questions generated!')
    } catch {
      toast('error', 'Question generation failed — is Ollama running?')
    } finally { setGenLoading(false) }
  }

  if (loading) return (
    <div className="flex min-h-screen"><Sidebar /><main className="flex-1"><PageLoader /></main></div>
  )
  if (!job) return null

  const a = job.assessment
  const scoreBar = (v: number) => (
    <div className="flex items-center gap-3">
      <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${v >= 70 ? 'bg-green-400' : v >= 50 ? 'bg-yellow-400' : 'bg-red-400'}`} style={{ width: `${v}%` }} />
      </div>
      <span className="text-sm font-semibold text-gray-700 w-10 text-right">{v}%</span>
    </div>
  )

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 p-8 overflow-y-auto">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center gap-3 mb-6">
            <Link href="/jobs" className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back to jobs">
              <ArrowLeft size={20} />
            </Link>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-bold text-gray-900 truncate">{job.title}</h1>
              <p className="text-gray-500 text-sm">{job.companyName}</p>
            </div>
            {job.matchScore != null && (
              <div className={`px-4 py-2 rounded-xl font-bold text-lg ${job.matchScore >= 75 ? 'bg-green-100 text-green-700' : job.matchScore >= 50 ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>
                {job.matchScore}% fit
              </div>
            )}
          </div>

          {/* Quick actions */}
          <div className="grid grid-cols-2 gap-3 mb-6">
            <Link href={`/quiz?jobId=${id}`} className="card hover:shadow-md transition-shadow flex items-center gap-3 py-4">
              <div className="w-10 h-10 bg-purple-100 text-purple-600 rounded-xl flex items-center justify-center">
                <BookOpen size={20} />
              </div>
              <div>
                <p className="font-semibold text-gray-900 text-sm">Practice Quiz</p>
                <p className="text-xs text-gray-400">Job-specific questions</p>
              </div>
            </Link>
            <Link href="/interview" className="card hover:shadow-md transition-shadow flex items-center gap-3 py-4">
              <div className="w-10 h-10 bg-primary-100 text-primary-600 rounded-xl flex items-center justify-center">
                <Video size={20} />
              </div>
              <div>
                <p className="font-semibold text-gray-900 text-sm">Mock Interview</p>
                <p className="text-xs text-gray-400">AI panel interview</p>
              </div>
            </Link>
          </div>

          {/* AI Analysis */}
          {a ? (
            <div className="space-y-4">
              <div className="card">
                <h2 className="font-semibold text-gray-800 mb-4 flex items-center gap-2"><TrendingUp size={18} /> Fit Analysis</h2>
                <div className="space-y-3">
                  <div><p className="text-xs text-gray-500 mb-1">Technical Fit</p>{scoreBar(a.technicalFit)}</div>
                  <div><p className="text-xs text-gray-500 mb-1">Cultural Fit</p>{scoreBar(a.culturalFit)}</div>
                  <div><p className="text-xs text-gray-500 mb-1">Experience Fit</p>{scoreBar(a.experienceFit)}</div>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="card">
                  <h3 className="font-semibold text-green-700 mb-2 flex items-center gap-1"><Target size={16} /> Strengths</h3>
                  <p className="text-sm text-gray-700 mb-3">{a.strengthSummary}</p>
                  <ul className="space-y-1">
                    {job.strengthAreas?.map(s => <li key={s} className="text-xs text-green-700 flex items-start gap-1"><span>✓</span>{s}</li>)}
                  </ul>
                </div>
                <div className="card">
                  <h3 className="font-semibold text-amber-700 mb-2 flex items-center gap-1"><Zap size={16} /> Gaps to Address</h3>
                  <p className="text-sm text-gray-700 mb-3">{a.gapSummary}</p>
                  <ul className="space-y-1">
                    {job.gapAreas?.map(g => <li key={g} className="text-xs text-amber-700 flex items-start gap-1"><span>↑</span>{g}</li>)}
                  </ul>
                </div>
              </div>

              {a.studyPlanSuggestions?.length > 0 && (
                <div className="card">
                  <h3 className="font-semibold text-gray-800 mb-3">Study Plan Suggestions</h3>
                  <ol className="space-y-2">
                    {a.studyPlanSuggestions.map((s, i) => (
                      <li key={i} className="flex items-start gap-3 text-sm">
                        <span className="w-6 h-6 bg-primary-100 text-primary-700 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0">{i+1}</span>
                        {s}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          ) : (
            <div className="card text-center py-10">
              <TrendingUp size={40} className="mx-auto text-gray-200 mb-3" />
              <p className="font-semibold text-gray-700">AI Analysis Running</p>
              <p className="text-sm text-gray-400 mt-1 mb-4">This usually takes 30–60 seconds. Refresh to check.</p>
              <button onClick={() => window.location.reload()} className="btn-secondary mx-auto flex items-center gap-2">
                <RefreshCw size={16} /> Check for results
              </button>
            </div>
          )}

          {/* Generate more questions */}
          <div className="card mt-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-gray-800">Interview Questions</h3>
                <p className="text-sm text-gray-500 mt-0.5">AI-generated questions specific to this role</p>
              </div>
              <button onClick={generateQuestions} disabled={genLoading} className="btn-secondary flex items-center gap-2 text-sm">
                {genLoading ? <><LoadingSpinner size={14} /> Generating…</> : <><RefreshCw size={14} /> Generate 30 more</>}
              </button>
            </div>
            <div className="mt-3 flex gap-3">
              <Link href={`/quiz?jobId=${id}`} className="btn-primary text-sm">Practice questions →</Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
