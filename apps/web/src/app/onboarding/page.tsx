'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AuthGuard } from '@/components/ui/AuthGuard'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useToast } from '@/components/ui/Toast'
import { profileApi, jobsApi } from '@/lib/api'
import { useAuthStore } from '@/lib/store'
import { CheckCircle, ArrowRight, ArrowLeft, Skip } from 'lucide-react'

type Step = 'welcome' | 'language' | 'resume' | 'job' | 'done'

const STEPS: Step[] = ['welcome', 'language', 'resume', 'job', 'done']

export default function OnboardingPage() {
  return <AuthGuard><OnboardingWizard /></AuthGuard>
}

function OnboardingWizard() {
  const router = useRouter()
  const { toast } = useToast()
  const { user } = useAuthStore()
  const [step, setStep] = useState<Step>('welcome')
  const [loading, setLoading] = useState(false)
  const [resumeText, setResumeText] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [jobDesc, setJobDesc] = useState('')

  const stepIndex = STEPS.indexOf(step)
  const progress = (stepIndex / (STEPS.length - 1)) * 100

  const next = () => setStep(STEPS[stepIndex + 1])
  const back = () => setStep(STEPS[stepIndex - 1])

  const saveResume = async () => {
    if (!resumeText.trim()) { next(); return }
    setLoading(true)
    try {
      await profileApi.uploadResume(resumeText)
      toast('success', 'Resume saved!')
    } catch { toast('warning', 'Resume save failed, you can add it later') }
    finally { setLoading(false) }
    next()
  }

  const saveJob = async () => {
    if (!jobTitle.trim() || !companyName.trim()) { next(); return }
    setLoading(true)
    try {
      await jobsApi.create({
        title: jobTitle,
        companyName,
        description: jobDesc || `Position: ${jobTitle} at ${companyName}`,
        domain: 'other',
        requirements: [],
      })
      toast('success', 'Job target created! AI analysis starting…')
    } catch { toast('warning', 'Job creation failed, you can add it later') }
    finally { setLoading(false) }
    next()
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-white flex items-center justify-center px-4">
      <div className="w-full max-w-lg">
        {/* Progress */}
        {step !== 'welcome' && step !== 'done' && (
          <div className="mb-8">
            <div className="flex justify-between text-xs text-gray-400 mb-2">
              <span>Step {stepIndex} of {STEPS.length - 2}</span>
              <span>{Math.round(progress)}% complete</span>
            </div>
            <div className="h-1.5 bg-gray-200 rounded-full">
              <div className="h-full bg-primary-500 rounded-full transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        {step === 'welcome' && (
          <div className="text-center card py-12">
            <div className="text-5xl mb-4">🎯</div>
            <h1 className="text-2xl font-extrabold text-gray-900 mb-2">
              Welcome, {user?.name?.split(' ')[0]}!
            </h1>
            <p className="text-gray-500 mb-8 max-w-sm mx-auto">
              Let's set up your profile in 2 minutes so your AI interview coach knows exactly how to help you.
            </p>
            <button onClick={next} className="btn-primary px-10 py-3.5 text-base">
              Let's go! →
            </button>
            <button onClick={() => router.push('/dashboard')} className="block text-sm text-gray-400 mt-4 mx-auto hover:text-gray-600">
              Skip setup for now
            </button>
          </div>
        )}

        {step === 'language' && (
          <div className="card">
            <h2 className="text-xl font-bold text-gray-900 mb-2">Interview Language</h2>
            <p className="text-gray-500 text-sm mb-6">AI will conduct your interviews and generate questions in this language</p>
            <div className="grid grid-cols-3 gap-3 mb-6">
              {[
                { code: 'en', label: 'English', flag: '🇬🇧' },
                { code: 'de', label: 'Deutsch', flag: '🇩🇪' },
                { code: 'zh', label: '中文', flag: '🇨🇳' },
              ].map(lang => (
                <button
                  key={lang.code}
                  onClick={() => {}}
                  className={`p-4 rounded-xl border-2 text-center transition-all ${user?.language === lang.code ? 'border-primary-500 bg-primary-50' : 'border-gray-200 hover:border-primary-300'}`}
                >
                  <div className="text-3xl mb-1">{lang.flag}</div>
                  <div className="text-sm font-medium">{lang.label}</div>
                </button>
              ))}
            </div>
            <div className="flex gap-3">
              <button onClick={back} className="btn-secondary flex items-center gap-1"><ArrowLeft size={16} /> Back</button>
              <button onClick={next} className="btn-primary flex-1">Continue <ArrowRight size={16} className="inline ml-1" /></button>
            </div>
          </div>
        )}

        {step === 'resume' && (
          <div className="card">
            <h2 className="text-xl font-bold text-gray-900 mb-2">Paste Your Resume</h2>
            <p className="text-gray-500 text-sm mb-4">
              Copy and paste your CV text. AI will extract your skills, experience, and education automatically.
            </p>
            <textarea
              value={resumeText}
              onChange={e => setResumeText(e.target.value)}
              rows={10}
              placeholder="Paste your resume / CV text here…"
              className="input resize-none mb-4 text-sm font-mono"
              aria-label="Resume text"
            />
            <div className="flex gap-3">
              <button onClick={back} className="btn-secondary flex items-center gap-1"><ArrowLeft size={16} /> Back</button>
              <button onClick={saveResume} disabled={loading} className="btn-primary flex-1 flex items-center justify-center gap-2">
                {loading ? <><LoadingSpinner size={16} /> Saving…</> : <>Save Resume <ArrowRight size={16} /></>}
              </button>
            </div>
            <button onClick={next} className="text-sm text-gray-400 hover:text-gray-600 mt-3 w-full text-center">
              Skip for now
            </button>
          </div>
        )}

        {step === 'job' && (
          <div className="card">
            <h2 className="text-xl font-bold text-gray-900 mb-2">What role are you applying for?</h2>
            <p className="text-gray-500 text-sm mb-4">
              Add your first job target to get tailored interview questions
            </p>
            <div className="space-y-3 mb-4">
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1 block">Job Title *</label>
                <input value={jobTitle} onChange={e => setJobTitle(e.target.value)} placeholder="e.g. Product Manager" className="input" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1 block">Company Name *</label>
                <input value={companyName} onChange={e => setCompanyName(e.target.value)} placeholder="e.g. Google" className="input" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1 block">Job Description (optional)</label>
                <textarea value={jobDesc} onChange={e => setJobDesc(e.target.value)} rows={4} placeholder="Paste key responsibilities or requirements…" className="input resize-none text-sm" />
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={back} className="btn-secondary flex items-center gap-1"><ArrowLeft size={16} /> Back</button>
              <button onClick={saveJob} disabled={loading} className="btn-primary flex-1 flex items-center justify-center gap-2">
                {loading ? <><LoadingSpinner size={16} /> Creating…</> : <>Create Job <ArrowRight size={16} /></>}
              </button>
            </div>
            <button onClick={next} className="text-sm text-gray-400 hover:text-gray-600 mt-3 w-full text-center">
              Skip for now
            </button>
          </div>
        )}

        {step === 'done' && (
          <div className="text-center card py-12">
            <CheckCircle size={64} className="mx-auto text-green-500 mb-4" />
            <h2 className="text-2xl font-extrabold text-gray-900 mb-2">You're all set! 🎉</h2>
            <p className="text-gray-500 mb-8">
              Your profile is ready. Start with a practice quiz or jump straight into a virtual interview.
            </p>
            <div className="flex flex-col gap-3">
              <button onClick={() => router.push('/quiz')} className="btn-primary py-3.5">
                Start Quiz Practice →
              </button>
              <button onClick={() => router.push('/interview')} className="btn-secondary py-3.5">
                Start Virtual Interview →
              </button>
              <button onClick={() => router.push('/dashboard')} className="text-sm text-gray-400 hover:text-gray-600">
                Go to Dashboard
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
