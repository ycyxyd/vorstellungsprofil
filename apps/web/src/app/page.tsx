'use client'

import Link from 'next/link'
import { useAuthStore } from '@/lib/store'
import { useHydrated } from '@/lib/useHydrated'
import { FeatureShowcase } from '@/components/ui/FeatureShowcase'
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher'
import { SHOWCASE_SLIDES } from '@/lib/showcase-slides'

export default function HomePage() {
  const token = useAuthStore(s => s.token)
  const hydrated = useHydrated()
  // The auth token lives in persisted storage, so it is absent during SSR and present right after
  // hydration. Deciding the nav on it before hydration is what produced the runtime hydration
  // error ("server rendered HTML didn't match the client"). Render the logged-out nav — which is
  // what the server can actually know — until the client has mounted.
  const showDashboardLink = hydrated && !!token

  return (
    <main className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-800 to-accent-600 text-white">
      <nav className="flex items-center justify-between px-8 py-5 max-w-7xl mx-auto">
        <div className="text-2xl font-bold tracking-tight">
          Interview<span className="text-primary-200">Ace</span>
        </div>
        <div className="flex items-center gap-4">
          <LanguageSwitcher />
          {showDashboardLink ? (
            <Link href="/dashboard" className="bg-white text-primary-900 font-semibold px-5 py-2 rounded-xl hover:bg-primary-50 transition-colors">
              Dashboard
            </Link>
          ) : (
            <div className="flex gap-3">
              <Link href="/login" className="text-primary-100 hover:text-white transition-colors font-medium">Sign In</Link>
              <Link href="/register" className="bg-white text-primary-900 font-semibold px-5 py-2 rounded-xl hover:bg-primary-50 transition-colors">
                Get Started Free
              </Link>
            </div>
          )}
        </div>
      </nav>

      <section className="max-w-4xl mx-auto text-center px-8 py-24">
        <div className="inline-block bg-primary-700/50 text-primary-200 text-sm font-medium px-4 py-1.5 rounded-full mb-6 border border-primary-600">
          AI-Powered • 3 Languages • Virtual Interviewers
        </div>
        <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight mb-6 leading-tight">
          Ace Every<br /><span className="text-primary-200">Interview</span>
        </h1>
        <p className="text-xl text-primary-100 mb-10 max-w-2xl mx-auto leading-relaxed">
          Practice with AI interviewers in English, Deutsch, and 中文. Get personalized coaching based on your resume and target role. 900+ questions. Unlimited practice.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link href="/register" className="bg-white text-primary-900 font-bold px-8 py-4 rounded-2xl text-lg hover:bg-primary-50 transition-colors shadow-xl">
            Start Free — No Credit Card
          </Link>
          <Link href="#features" className="bg-primary-700/50 border border-primary-600 text-white font-semibold px-8 py-4 rounded-2xl text-lg hover:bg-primary-700 transition-colors">
            See How It Works
          </Link>
        </div>
      </section>

      {/* Manually-controlled showcase (no autoplay by default) — the main CTA above stays visible
          regardless of which panel is selected, per docs/02 §5. */}
      <FeatureShowcase slides={SHOWCASE_SLIDES} />

      <section id="features" className="max-w-6xl mx-auto px-8 pb-24 grid md:grid-cols-3 gap-6">
        {[
          {
            icon: '🎯',
            title: 'AI Profile Analysis',
            desc: 'Upload your resume, link XING/LinkedIn. AI analyses your fit for the target role and shows exactly what to improve.'
          },
          {
            icon: '📚',
            title: '900+ Interview Questions',
            desc: 'Quiz mode like a driving test. Random or sequential. Categorized by importance: critical, high, medium. Reveal answers on demand.'
          },
          {
            icon: '🤖',
            title: 'Virtual Interview Panel',
            desc: 'Face HR, your future manager, a domain expert, and the CEO. Multi-round simulation. Detailed scoring and feedback.'
          },
        ].map(f => (
          <div key={f.title} className="bg-primary-800/50 border border-primary-700 rounded-2xl p-6">
            <div className="text-4xl mb-4">{f.icon}</div>
            <h3 className="text-xl font-bold mb-2">{f.title}</h3>
            <p className="text-primary-200">{f.desc}</p>
          </div>
        ))}
      </section>

      <section className="max-w-4xl mx-auto px-8 pb-24 text-center">
        <h2 className="text-3xl font-bold mb-8">Free vs Pro</h2>
        <div className="grid md:grid-cols-2 gap-6 text-left">
          <div className="bg-primary-800/40 border border-primary-700 rounded-2xl p-6">
            <h3 className="text-xl font-bold mb-4">Free</h3>
            <ul className="space-y-2 text-primary-200">
              <li>✓ 1 Virtual Interview per week</li>
              <li>✓ 100 quiz questions</li>
              <li>✓ 1 job target with AI analysis</li>
              <li>✓ All 3 languages</li>
            </ul>
          </div>
          <div className="bg-white text-primary-900 rounded-2xl p-6 shadow-xl">
            <h3 className="text-xl font-bold mb-1">Pro</h3>
            <div className="text-2xl font-extrabold text-primary-600 mb-4">€9.99/month</div>
            <ul className="space-y-2 text-gray-700">
              <li>✓ Unlimited virtual interviews</li>
              <li>✓ All 900+ quiz questions</li>
              <li>✓ Unlimited job targets</li>
              <li>✓ Multi-round interview simulation</li>
              <li>✓ Detailed performance analytics</li>
              <li>✓ Priority AI response speed</li>
            </ul>
          </div>
        </div>
      </section>
    </main>
  )
}
