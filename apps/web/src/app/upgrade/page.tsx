'use client'

import Link from 'next/link'
import { useAuthStore } from '@/lib/store'
import { CheckCircle, Zap, ArrowLeft } from 'lucide-react'

const FREE_FEATURES = [
  '1 virtual interview per week',
  '100 quiz questions',
  '1 job target with AI analysis',
  'All 3 languages (EN, DE, 中文)',
  'Basic feedback report',
]

const PRO_FEATURES = [
  'Unlimited virtual interviews',
  'All 900+ quiz questions',
  'Unlimited job targets',
  'Multi-round interview simulation (up to 3 rounds)',
  'Full panel: HR + Manager + Expert + CEO',
  'Detailed performance analytics',
  'PDF feedback export',
  'Priority AI response speed',
  'Session recording & replay',
]

export default function UpgradePage() {
  const { user } = useAuthStore()
  const isPro = user?.subscriptionTier !== 'free'

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-900 via-primary-900 to-slate-900 text-white">
      <div className="max-w-5xl mx-auto px-8 py-12">
        <div className="flex items-center gap-3 mb-10">
          <Link href="/dashboard" className="p-2 bg-white/10 hover:bg-white/20 rounded-xl transition-colors" aria-label="Back">
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-3xl font-extrabold">Upgrade to Pro</h1>
            <p className="text-primary-200 mt-1">Unlimited practice until you land the job</p>
          </div>
        </div>

        {isPro ? (
          <div className="card bg-green-900/40 border-green-700 text-center py-12">
            <CheckCircle size={48} className="mx-auto text-green-400 mb-4" />
            <h2 className="text-2xl font-bold text-white mb-2">You're already on Pro!</h2>
            <p className="text-green-200 mb-6">Enjoy unlimited interviews and the full question bank.</p>
            <Link href="/dashboard" className="bg-white text-gray-900 font-bold px-8 py-3 rounded-xl inline-block hover:bg-gray-100 transition-colors">
              Back to Dashboard
            </Link>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-6">
            {/* Free card */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-8">
              <div className="mb-6">
                <h2 className="text-xl font-bold text-white">Free</h2>
                <div className="text-4xl font-extrabold text-white mt-2">€0 <span className="text-lg font-normal text-gray-400">/month</span></div>
                <p className="text-gray-400 text-sm mt-1">Perfect to try InterviewAce</p>
              </div>
              <ul className="space-y-3 mb-8">
                {FREE_FEATURES.map(f => (
                  <li key={f} className="flex items-center gap-3 text-sm text-gray-300">
                    <CheckCircle size={16} className="text-gray-500 flex-shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
              <div className="bg-white/5 border border-white/10 rounded-xl py-3 text-center text-gray-400 text-sm font-medium">
                Your current plan
              </div>
            </div>

            {/* Pro card */}
            <div className="bg-gradient-to-br from-primary-600 to-accent-600 rounded-2xl p-8 relative overflow-hidden shadow-2xl">
              <div className="absolute top-4 right-4 bg-yellow-400 text-yellow-900 text-xs font-bold px-2.5 py-1 rounded-full">
                BEST VALUE
              </div>
              <div className="mb-6">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Zap size={20} /> Pro
                </h2>
                <div className="text-4xl font-extrabold text-white mt-2">
                  €9.99 <span className="text-lg font-normal text-primary-200">/month</span>
                </div>
                <p className="text-primary-200 text-sm mt-1">Cancel anytime</p>
              </div>
              <ul className="space-y-3 mb-8">
                {PRO_FEATURES.map(f => (
                  <li key={f} className="flex items-center gap-3 text-sm text-white">
                    <CheckCircle size={16} className="text-primary-200 flex-shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
              <button
                onClick={() => alert('Stripe integration coming soon! Set STRIPE_SECRET_KEY in .env to enable payments.')}
                className="w-full bg-white text-primary-900 font-bold py-4 rounded-xl hover:bg-primary-50 transition-colors text-lg"
              >
                Upgrade Now →
              </button>
              <p className="text-center text-xs text-primary-200 mt-3">Secure payment via Stripe · Cancel anytime</p>
            </div>
          </div>
        )}

        {/* FAQ */}
        <div className="mt-12">
          <h2 className="text-xl font-bold text-white mb-6">FAQ</h2>
          <div className="grid md:grid-cols-2 gap-4">
            {[
              { q: 'Can I cancel anytime?', a: 'Yes, cancel directly in your account settings. No questions asked.' },
              { q: 'Do I lose my data if I cancel?', a: 'No. Your profiles, job targets, and history are always saved.' },
              { q: 'What languages are supported?', a: 'English, German (Deutsch), and Chinese (中文) — for both UI and AI interviews.' },
              { q: 'How many questions does Pro unlock?', a: 'Pro unlocks the full question bank (900+ questions) plus AI-generated job-specific questions.' },
            ].map(item => (
              <div key={item.q} className="bg-white/5 border border-white/10 rounded-xl p-5">
                <p className="font-semibold text-white mb-2 text-sm">{item.q}</p>
                <p className="text-gray-400 text-sm">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  )
}
