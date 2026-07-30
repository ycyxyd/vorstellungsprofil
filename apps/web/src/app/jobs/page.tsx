'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Sidebar } from '@/components/ui/Sidebar'
import { AuthGuard } from '@/components/ui/AuthGuard'
import { SkeletonCard } from '@/components/ui/LoadingSpinner'
import { useToast } from '@/components/ui/Toast'
import { jobsApi } from '@/lib/api'
import { Briefcase, Plus, Trash2, TrendingUp, ChevronRight, RefreshCw } from 'lucide-react'

type Job = {
  id: string
  title: string
  companyName: string
  domain: string
  matchScore?: number
  strengthAreas: string[]
  gapAreas: string[]
  createdAt: string
  assessment?: { overallScore: number; strengthSummary: string; gapSummary: string } | null
}

export default function JobsPage() {
  return <AuthGuard><JobsContent /></AuthGuard>
}

function JobsContent() {
  const { toast } = useToast()
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [analyzing, setAnalyzing] = useState<string | null>(null)

  useEffect(() => {
    jobsApi.list()
      .then(r => setJobs(r.data as Job[]))
      .catch(() => toast('error', 'Could not load job targets'))
      .finally(() => setLoading(false))
  }, [])

  const deleteJob = async (id: string, e: React.MouseEvent) => {
    e.preventDefault()
    if (!confirm('Delete this job target?')) return
    setDeleting(id)
    try {
      await jobsApi.delete(id)
      setJobs(j => j.filter(x => x.id !== id))
      toast('success', 'Job target deleted')
    } catch { toast('error', 'Delete failed') }
    finally { setDeleting(null) }
  }

  const triggerAnalysis = async (id: string, e: React.MouseEvent) => {
    e.preventDefault()
    setAnalyzing(id)
    try {
      await jobsApi.create // won't work - use analyze endpoint
      const r = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/api/jobs/${id}/analyze`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      })
      if (r.ok) toast('info', 'Analysis started — check back in a moment')
      else toast('error', 'Analysis failed')
    } catch { toast('error', 'Analysis failed') }
    finally { setAnalyzing(null) }
  }

  const scoreColor = (s?: number) =>
    !s ? 'text-gray-400 bg-gray-50' :
    s >= 75 ? 'text-green-700 bg-green-50' :
    s >= 50 ? 'text-yellow-700 bg-amber-50' :
    'text-red-700 bg-red-50'

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 p-8">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <Briefcase size={24} /> Job Targets
              </h1>
              <p className="text-sm text-gray-500 mt-1">Each job target gets its own question bank and AI analysis</p>
            </div>
            <Link href="/jobs/new" className="btn-primary flex items-center gap-2">
              <Plus size={16} /> Add Job Target
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3">{[1,2,3].map(i => <SkeletonCard key={i} />)}</div>
          ) : jobs.length === 0 ? (
            <div className="text-center py-16">
              <Briefcase size={48} className="mx-auto text-gray-200 mb-4" />
              <h3 className="font-semibold text-gray-700 mb-2">No job targets yet</h3>
              <p className="text-sm text-gray-400 mb-6">Add the role you're applying for to get personalized interview prep</p>
              <Link href="/jobs/new" className="btn-primary">Add your first job target →</Link>
            </div>
          ) : (
            <div className="space-y-4">
              {jobs.map(job => (
                <Link key={job.id} href={`/jobs/${job.id}`} className="card block hover:shadow-md transition-shadow group">
                  <div className="flex items-start gap-4">
                    <div className={`w-14 h-14 rounded-xl flex flex-col items-center justify-center font-bold flex-shrink-0 ${scoreColor(job.matchScore)}`}>
                      {job.matchScore != null ? (
                        <>
                          <span className="text-lg leading-none">{job.matchScore}</span>
                          <span className="text-xs opacity-70">%</span>
                        </>
                      ) : (
                        <TrendingUp size={20} className="opacity-30" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-semibold text-gray-900 group-hover:text-primary-600 transition-colors">
                            {job.title}
                          </h3>
                          <p className="text-sm text-gray-500">{job.companyName} · <span className="capitalize">{job.domain.replace('_', ' ')}</span></p>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <button
                            onClick={e => triggerAnalysis(job.id, e)}
                            disabled={analyzing === job.id}
                            title="Re-run AI analysis"
                            className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                          >
                            <RefreshCw size={15} className={analyzing === job.id ? 'animate-spin' : ''} />
                          </button>
                          <button
                            onClick={e => deleteJob(job.id, e)}
                            disabled={deleting === job.id}
                            title="Delete job target"
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 size={15} />
                          </button>
                          <ChevronRight size={18} className="text-gray-300" />
                        </div>
                      </div>

                      {job.assessment && (
                        <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                          {job.strengthAreas?.slice(0, 2).map(s => (
                            <span key={s} className="text-green-700 bg-green-50 px-2 py-1 rounded-lg truncate">✓ {s}</span>
                          ))}
                          {job.gapAreas?.slice(0, 2).map(g => (
                            <span key={g} className="text-amber-700 bg-amber-50 px-2 py-1 rounded-lg truncate">↑ {g}</span>
                          ))}
                        </div>
                      )}

                      {!job.assessment && !job.matchScore && (
                        <p className="text-xs text-gray-400 mt-1 italic">AI analysis pending…</p>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
