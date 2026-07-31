'use client'

import { useEffect, useState } from 'react'
import { Sidebar } from '@/components/ui/Sidebar'
import { AuthGuard } from '@/components/ui/AuthGuard'
import { PageLoader, LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useToast } from '@/components/ui/Toast'
import { profileApi } from '@/lib/api'
import { registerForWebPush } from '@/lib/push'
import { User, Link2, FileText, CheckCircle, Upload, Bell } from 'lucide-react'

type Profile = {
  resumeText?: string
  linkedinUrl?: string
  xingUrl?: string
  facebookUrl?: string
  personalWebsiteUrl?: string
  parsedSkills?: string[]
}

export default function ProfilePage() {
  return (
    <AuthGuard>
      <ProfileContent />
    </AuthGuard>
  )
}

function ProfileContent() {
  const { toast } = useToast()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [importUrl, setImportUrl] = useState('')
  const [importing, setImporting] = useState(false)
  const [resumeText, setResumeText] = useState('')
  const [parsingResume, setParsingResume] = useState(false)
  const [activeTab, setActiveTab] = useState<'resume' | 'links'>('resume')
  const [pushBusy, setPushBusy] = useState(false)
  const [pushEnabled, setPushEnabled] = useState(false)

  useEffect(() => {
    profileApi.get()
      .then(r => {
        setProfile(r.data)
        setResumeText((r.data as Profile)?.resumeText || '')
      })
      .catch(() => toast('error', 'Could not load profile'))
      .finally(() => setLoading(false))
  }, [])

  const saveLinks = async () => {
    setSaving(true)
    try {
      const updated = await profileApi.update({
        linkedinUrl: (profile?.linkedinUrl || undefined),
        xingUrl: (profile?.xingUrl || undefined),
        facebookUrl: (profile?.facebookUrl || undefined),
        personalWebsiteUrl: (profile?.personalWebsiteUrl || undefined),
      })
      setProfile(updated.data as Profile)
      toast('success', 'Profile links saved!')
    } catch {
      toast('error', 'Failed to save links')
    } finally { setSaving(false) }
  }

  const parseResume = async () => {
    if (!resumeText.trim()) { toast('warning', 'Please paste your resume text first'); return }
    setParsingResume(true)
    try {
      const r = await profileApi.uploadResume(resumeText)
      setProfile(r.data.profile as Profile)
      toast('success', `Resume parsed! Found ${(r.data.parsed?.skills?.length || 0)} skills.`)
    } catch {
      toast('error', 'Resume parsing failed. Please try again.')
    } finally { setParsingResume(false) }
  }

  const enablePush = async () => {
    setPushBusy(true)
    try {
      const result = await registerForWebPush()
      if (result.status === 'registered') {
        setPushEnabled(true)
        toast('success', 'Notifications enabled for this browser')
      } else if (result.status === 'denied') {
        toast('warning', 'Notifications blocked. Enable them in your browser settings to get reminders.')
      } else {
        toast('warning', result.reason)
      }
    } catch {
      toast('error', 'Could not enable notifications')
    } finally { setPushBusy(false) }
  }

  const importFromUrl = async () => {
    if (!importUrl.trim()) { toast('warning', 'Please enter a URL'); return }
    setImporting(true)
    try {
      const r = await profileApi.importFromUrl(importUrl)
      setProfile(r.data.profile as Profile)
      setResumeText((r.data.profile as Profile)?.resumeText || '')
      setImportUrl('')
      toast('success', 'Profile imported from URL!')
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } } }
      toast('error', err.response?.data?.error || 'Could not import from that URL')
    } finally { setImporting(false) }
  }

  if (loading) return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1"><PageLoader /></main>
    </div>
  )

  const skills = profile?.parsedSkills || []

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 p-8 overflow-y-auto">
        <div className="max-w-3xl mx-auto">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <User size={24} /> Your Professional Profile
            </h1>
            <p className="text-gray-500 text-sm mt-1">
              The more detail you provide, the better your AI interview prep will be
            </p>
          </div>

          {/* Notifications */}
          <div className="card mb-6">
            <h2 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
              <Bell size={18} /> Notifications
            </h2>
            <p className="text-sm text-gray-500 mb-3">
              Get reminded when your fit analysis is ready, your weekly interview resets, and when
              quiz questions are due for review.
            </p>
            <button
              onClick={enablePush}
              disabled={pushBusy || pushEnabled}
              className={pushEnabled ? 'btn-secondary flex items-center gap-2' : 'btn-primary flex items-center gap-2'}
            >
              {pushEnabled
                ? <><CheckCircle size={16} /> Notifications enabled</>
                : pushBusy ? <><LoadingSpinner size={16} /> Enabling…</> : <><Bell size={16} /> Enable notifications</>}
            </button>
          </div>

          {/* Import from URL */}
          <div className="card mb-6">
            <h2 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
              <Link2 size={18} /> Import from Social Profile
            </h2>
            <p className="text-sm text-gray-500 mb-3">
              Paste your LinkedIn, XING, or personal website URL to auto-import your profile
            </p>
            <div className="flex gap-2">
              <input
                value={importUrl}
                onChange={e => setImportUrl(e.target.value)}
                placeholder="https://www.linkedin.com/in/your-name"
                className="input flex-1 text-sm"
                aria-label="Profile URL"
              />
              <button onClick={importFromUrl} disabled={importing} className="btn-primary flex items-center gap-2 whitespace-nowrap">
                {importing ? <><LoadingSpinner size={16} /> Importing…</> : <><Upload size={16} /> Import</>}
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 p-1 bg-gray-100 rounded-xl mb-6 w-fit">
            {(['resume', 'links'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors capitalize ${activeTab === tab ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}
              >
                {tab === 'resume' ? 'Resume / CV' : 'Social Links'}
              </button>
            ))}
          </div>

          {activeTab === 'resume' && (
            <div className="card">
              <h2 className="font-semibold text-gray-800 mb-1 flex items-center gap-2">
                <FileText size={18} /> Resume Text
              </h2>
              <p className="text-sm text-gray-500 mb-3">
                Paste your complete CV/resume text. AI will extract your skills, experience, and education.
              </p>
              <textarea
                value={resumeText}
                onChange={e => setResumeText(e.target.value)}
                placeholder="Paste your entire resume here — work experience, education, skills, achievements…"
                rows={14}
                className="input resize-y mb-4 font-mono text-xs leading-relaxed"
                aria-label="Resume text"
              />
              <div className="flex items-center justify-between">
                <div className="text-xs text-gray-400">{resumeText.length} characters</div>
                <button onClick={parseResume} disabled={parsingResume} className="btn-primary flex items-center gap-2">
                  {parsingResume ? <><LoadingSpinner size={16} /> Analyzing…</> : '→ Parse with AI'}
                </button>
              </div>

              {skills.length > 0 && (
                <div className="mt-4 p-4 bg-green-50 border border-green-100 rounded-xl">
                  <p className="text-sm font-medium text-green-800 mb-2 flex items-center gap-1">
                    <CheckCircle size={16} /> {skills.length} Skills detected
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(skills as string[]).map((s: string) => (
                      <span key={s} className="bg-green-100 text-green-800 text-xs px-2.5 py-1 rounded-full">{s}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'links' && (
            <div className="card space-y-4">
              {[
                { key: 'linkedinUrl', label: 'LinkedIn URL', placeholder: 'https://linkedin.com/in/yourname' },
                { key: 'xingUrl', label: 'XING URL', placeholder: 'https://www.xing.com/profile/yourname' },
                { key: 'facebookUrl', label: 'Facebook URL', placeholder: 'https://facebook.com/yourname' },
                { key: 'personalWebsiteUrl', label: 'Personal Website', placeholder: 'https://yourname.com' },
              ].map(field => (
                <div key={field.key}>
                  <label className="text-sm font-medium text-gray-700 mb-1 block">{field.label}</label>
                  <input
                    value={(profile as Record<string, string>)?.[field.key] || ''}
                    onChange={e => setProfile(p => ({ ...p, [field.key]: e.target.value }))}
                    placeholder={field.placeholder}
                    type="url"
                    className="input text-sm"
                  />
                </div>
              ))}
              <button onClick={saveLinks} disabled={saving} className="btn-primary flex items-center gap-2">
                {saving ? <><LoadingSpinner size={16} /> Saving…</> : 'Save Links'}
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
