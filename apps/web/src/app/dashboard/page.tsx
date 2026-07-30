'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuthStore, useAppStore } from '@/lib/store'
import { Sidebar } from '@/components/ui/Sidebar'
import { AuthGuard } from '@/components/ui/AuthGuard'
import { jobsApi, interviewApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
import type { Language } from '@interviewace/shared'
import { Briefcase, Video, BookOpen, TrendingUp, Plus, Clock } from 'lucide-react'

export default function DashboardPage() {
  return <AuthGuard><DashboardContent /></AuthGuard>
}

function DashboardContent() {
  const { user } = useAuthStore()
  const { language } = useAppStore()
  const { t } = useTranslation(language as Language)
  const [stats, setStats] = useState({ jobs: 0, interviews: 0, avgScore: 0 })

  useEffect(() => {
    Promise.all([jobsApi.list(), interviewApi.list()]).then(([jobs, interviews]) => {
      const completed = (interviews.data as unknown[]).filter((i: unknown) => (i as { status: string }).status === 'completed')
      const avgScore = completed.length
        ? Math.round(completed.reduce((sum: number, i: unknown) => sum + ((i as { overallScore?: number }).overallScore || 0), 0) / completed.length)
        : 0
      setStats({ jobs: (jobs.data as unknown[]).length, interviews: (interviews.data as unknown[]).length, avgScore })
    }).catch(() => {})
  }, [])

  const isPro = user?.subscriptionTier !== 'free'

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 p-8">
        <div className="max-w-5xl mx-auto">
          <div className="mb-8">
            <h1 className="text-2xl font-bold text-gray-900">
              {t('dashboard.welcome')}, {user?.name?.split(' ')[0]} 👋
            </h1>
            <p className="text-gray-500 mt-1">{t('dashboard.ready')}</p>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 mb-8">
            <StatCard icon={<Briefcase size={20} />} label="Job Targets" value={stats.jobs} color="blue" />
            <StatCard icon={<Video size={20} />} label="Interviews Done" value={stats.interviews} color="purple" />
            <StatCard icon={<TrendingUp size={20} />} label="Avg. Score" value={`${stats.avgScore}%`} color="green" />
          </div>

          {/* Free tier notice */}
          {!isPro && (
            <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-2xl p-5 mb-8 flex items-center justify-between">
              <div>
                <p className="font-semibold text-amber-800">Free Account Limits</p>
                <p className="text-sm text-amber-600 mt-0.5">
                  {t('free.limit.interview')} · {t('free.limit.quiz')}
                </p>
              </div>
              <Link href="/upgrade" className="bg-amber-500 hover:bg-amber-600 text-white font-semibold px-5 py-2 rounded-xl text-sm transition-colors">
                Upgrade to Pro
              </Link>
            </div>
          )}

          {/* Quick Actions */}
          <div className="grid md:grid-cols-3 gap-4">
            <ActionCard
              href="/jobs/new"
              icon={<Plus size={24} />}
              title="Add Job Target"
              desc="Paste job description, link company website"
              color="bg-primary-600"
            />
            <ActionCard
              href="/quiz"
              icon={<BookOpen size={24} />}
              title="Quiz Practice"
              desc={isPro ? 'All 900+ questions' : '100 questions (free)'}
              color="bg-purple-600"
            />
            <ActionCard
              href="/interview"
              icon={<Video size={24} />}
              title="Virtual Interview"
              desc={isPro ? 'Unlimited sessions' : '1 per week (free)'}
              color="bg-green-600"
            />
          </div>
        </div>
      </main>
    </div>
  )
}

function StatCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string | number; color: string }) {
  const colors: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-600',
    purple: 'bg-purple-50 text-purple-600',
    green: 'bg-green-50 text-green-600',
  }
  return (
    <div className="card flex items-center gap-4">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${colors[color]}`}>
        {icon}
      </div>
      <div>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        <p className="text-sm text-gray-500">{label}</p>
      </div>
    </div>
  )
}

function ActionCard({ href, icon, title, desc, color }: { href: string; icon: React.ReactNode; title: string; desc: string; color: string }) {
  return (
    <Link href={href} className="card hover:shadow-md transition-shadow group">
      <div className={`w-12 h-12 rounded-xl ${color} text-white flex items-center justify-center mb-4 group-hover:scale-105 transition-transform`}>
        {icon}
      </div>
      <h3 className="font-semibold text-gray-900 mb-1">{title}</h3>
      <p className="text-sm text-gray-500">{desc}</p>
    </Link>
  )
}
