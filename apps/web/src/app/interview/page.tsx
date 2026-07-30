'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Sidebar } from '@/components/ui/Sidebar'
import { interviewApi, jobsApi } from '@/lib/api'
import { useAuthStore } from '@/lib/store'
import { Video, Plus, ChevronRight, Clock, Users, ListChecks, Minus, Check } from 'lucide-react'

type InterviewSummary = {
  id: string
  title: string
  status: string
  overallScore?: number
  rounds: string[]
  language: string
  createdAt: string
  jobTarget: { title: string; companyName: string }
}

const INTERVIEWER_PRESETS = [
  { role: 'hr', name: 'Sarah', label: 'HR Recruiter', labelZh: '人力资源', icon: '👩‍💼' },
  { role: 'hiring_manager', name: 'Michael', label: 'Hiring Manager', labelZh: '用人经理', icon: '👔' },
  { role: 'technical_lead', name: 'Alex', label: 'Technical Lead', labelZh: '技术负责人', icon: '💻' },
  { role: 'domain_expert', name: 'Dr. Chen', label: 'Domain Expert', labelZh: '领域专家', icon: '🎓' },
  { role: 'ceo_founder', name: 'James', label: 'CEO / Founder', labelZh: '首席执行官', icon: '🏆' },
]

const ROUND_PRESETS = [
  { value: 'hr_screen', label: 'HR 初筛', labelEn: 'HR Screen' },
  { value: 'technical', label: '技术面试', labelEn: 'Technical Round' },
  { value: 'behavioral', label: '综合面试', labelEn: 'Behavioral Round' },
  { value: 'final', label: '终面', labelEn: 'Final Round' },
]

const DURATION_OPTIONS = [
  { value: 15, label: '15 分钟' },
  { value: 30, label: '30 分钟' },
  { value: 45, label: '45 分钟' },
  { value: 60, label: '60 分钟' },
  { value: 90, label: '90 分钟' },
  { value: 120, label: '2 小时' },
]

const AGENDA_PRESETS = [
  { value: 'self_intro',    label: '自我介绍',     labelEn: 'Self Introduction',      icon: '👋', time: '3–5 min' },
  { value: 'career_review', label: '职业经历回顾', labelEn: 'Career History Review',   icon: '📋', time: '10 min'  },
  { value: 'behavioral',    label: '行为问题',     labelEn: 'Behavioral (STAR)',       icon: '⭐', time: '15 min'  },
  { value: 'technical',     label: '技术评估',     labelEn: 'Technical Assessment',    icon: '💻', time: '20 min'  },
  { value: 'case_study',    label: '案例分析',     labelEn: 'Case Study',              icon: '📊', time: '15 min'  },
  { value: 'situational',   label: '情境问题',     labelEn: 'Situational Questions',   icon: '🎯', time: '10 min'  },
  { value: 'stress',        label: '压力测试',     labelEn: 'Stress Interview',        icon: '🔥', time: '5 min'   },
  { value: 'qa',            label: '反问环节',     labelEn: 'Your Q&A',               icon: '❓', time: '5 min'   },
  { value: 'salary',        label: '薪酬讨论',     labelEn: 'Salary Discussion',       icon: '💰', time: '5 min'   },
]

const DEFAULT_AGENDA = ['self_intro', 'behavioral', 'qa']

type FormState = {
  jobTargetId: string
  title: string
  rounds: string[]
  interviewers: string[]
  language: string
  durationMinutes: number
  interviewerCount: number
  agenda: string[]
}

export default function InterviewListPage() {
  const { user } = useAuthStore()
  const isPro = user?.subscriptionTier !== 'free'
  const [sessions, setSessions] = useState<InterviewSummary[]>([])
  const [jobs, setJobs] = useState<Array<{ id: string; title: string; companyName: string }>>([])
  const [showCreate, setShowCreate] = useState(false)
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState<FormState>({
    jobTargetId: '',
    title: 'My Interview',
    rounds: ['behavioral'],
    interviewers: ['hr', 'hiring_manager'],
    language: user?.language || 'en',
    durationMinutes: 45,
    interviewerCount: 2,
    agenda: DEFAULT_AGENDA,
  })

  useEffect(() => {
    interviewApi.list().then(r => setSessions(r.data as InterviewSummary[])).catch(() => {})
    jobsApi.list().then(r => setJobs(r.data as typeof jobs)).catch(() => {})
  }, [])

  // When interviewerCount changes, auto-select that many interviewers in order
  const applyInterviewerCount = (count: number) => {
    const selected = INTERVIEWER_PRESETS.slice(0, count).map(p => p.role)
    setForm(f => ({ ...f, interviewerCount: count, interviewers: selected }))
  }

  const openCreate = () => {
    setStep(1)
    setForm({
      jobTargetId: '',
      title: 'My Interview',
      rounds: ['behavioral'],
      interviewers: ['hr', 'hiring_manager'],
      language: user?.language || 'en',
      durationMinutes: 45,
      interviewerCount: 2,
      agenda: DEFAULT_AGENDA,
    })
    setShowCreate(true)
  }

  const handleCreate = async () => {
    if (!form.jobTargetId || form.interviewers.length === 0) return
    setCreating(true)
    try {
      const res = await interviewApi.create({
        jobTargetId: form.jobTargetId,
        title: form.title,
        rounds: form.rounds,
        language: form.language,
        durationMinutesPerRound: form.durationMinutes,
        agenda: form.agenda,
        interviewers: form.interviewers.map(role => {
          const preset = INTERVIEWER_PRESETS.find(p => p.role === role)!
          return { role, name: preset.name, personality: 'professional', focusAreas: [], language: form.language }
        }),
      })
      window.location.href = `/interview/${(res.data as { id: string }).id}`
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } }
      if (err.response?.data?.message) alert(err.response.data.message)
    } finally { setCreating(false) }
  }

  const toggleAgenda = (value: string) => {
    setForm(f => ({
      ...f,
      agenda: f.agenda.includes(value)
        ? f.agenda.filter(a => a !== value)
        : [...f.agenda, value],
    }))
  }

  const toggleInterviewer = (role: string) => {
    setForm(f => {
      const next = f.interviewers.includes(role)
        ? f.interviewers.filter(r => r !== role)
        : [...f.interviewers, role]
      return { ...f, interviewers: next, interviewerCount: next.length }
    })
  }

  const step1Valid = !!form.jobTargetId
  const step3Valid = form.interviewers.length > 0

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 p-8">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <Video size={24} /> Virtual Interviews
              </h1>
              {!isPro && (
                <p className="text-sm text-amber-600 mt-1">
                  Free: 1 interview/week · <Link href="/upgrade" className="underline">Upgrade for unlimited</Link>
                </p>
              )}
            </div>
            <button onClick={openCreate} className="btn-primary flex items-center gap-2">
              <Plus size={16} /> New Interview
            </button>
          </div>

          {/* ── Wizard ─────────────────────────────────────────────── */}
          {showCreate && (
            <div className="card mb-6 border-2 border-primary-200">

              {/* Step indicator */}
              <div className="flex items-center gap-2 mb-6">
                {([
                  { n: 1, label: '基本信息' },
                  { n: 2, label: '面试规划' },
                  { n: 3, label: '面试官团队' },
                ] as const).map(({ n, label }, i) => (
                  <div key={n} className="flex items-center gap-2">
                    {i > 0 && <div className={`h-px w-8 ${step > i ? 'bg-primary-500' : 'bg-gray-200'}`} />}
                    <div className="flex items-center gap-1.5">
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold transition-colors ${
                        step === n ? 'bg-primary-600 text-white' :
                        step > n  ? 'bg-primary-100 text-primary-700' :
                                    'bg-gray-100 text-gray-400'
                      }`}>
                        {step > n ? <Check size={14} /> : n}
                      </div>
                      <span className={`text-sm font-medium hidden sm:block ${step === n ? 'text-primary-700' : 'text-gray-400'}`}>
                        {label}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* ── Step 1: 基本信息 ─── */}
              {step === 1 && (
                <div className="space-y-4">
                  <h2 className="font-bold text-lg text-gray-800">基本信息</h2>

                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 block">目标职位 *</label>
                    <select
                      className="input"
                      value={form.jobTargetId}
                      onChange={e => {
                        const job = jobs.find(j => j.id === e.target.value)
                        setForm(f => ({
                          ...f,
                          jobTargetId: e.target.value,
                          title: job ? `${job.title} @ ${job.companyName}` : f.title,
                        }))
                      }}
                    >
                      <option value="">-- 选择目标职位 --</option>
                      {jobs.map(j => (
                        <option key={j.id} value={j.id}>{j.title} @ {j.companyName}</option>
                      ))}
                    </select>
                    {jobs.length === 0 && (
                      <p className="text-xs text-amber-600 mt-1">
                        还没有职位目标，请先 <Link href="/jobs/new" className="underline">添加一个</Link>
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium text-gray-700 mb-1 block">面试语言</label>
                      <select
                        className="input"
                        value={form.language}
                        onChange={e => setForm(f => ({ ...f, language: e.target.value }))}
                      >
                        <option value="en">English</option>
                        <option value="de">Deutsch</option>
                        <option value="zh">中文</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-700 mb-1 block">面试轮次</label>
                      <select
                        className="input"
                        value={form.rounds[0]}
                        onChange={e => setForm(f => ({ ...f, rounds: [e.target.value] }))}
                      >
                        {ROUND_PRESETS.map(r => (
                          <option key={r.value} value={r.value}>{r.label} · {r.labelEn}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 block">面试标题</label>
                    <input
                      className="input"
                      value={form.title}
                      onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                      placeholder="e.g. Google SWE Final Round"
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button onClick={() => setShowCreate(false)} className="btn-secondary">取消</button>
                    <button
                      onClick={() => setStep(2)}
                      disabled={!step1Valid}
                      className="btn-primary"
                    >
                      下一步 →
                    </button>
                  </div>
                </div>
              )}

              {/* ── Step 2: 面试规划 ─── */}
              {step === 2 && (
                <div className="space-y-6">
                  <h2 className="font-bold text-lg text-gray-800">面试规划</h2>

                  {/* Duration */}
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-1.5">
                      <Clock size={14} /> 面试时长
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {DURATION_OPTIONS.map(opt => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setForm(f => ({ ...f, durationMinutes: opt.value }))}
                          className={`px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${
                            form.durationMinutes === opt.value
                              ? 'bg-primary-600 text-white border-primary-600'
                              : 'bg-white text-gray-700 border-gray-200 hover:border-primary-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Interviewer count */}
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-1.5">
                      <Users size={14} /> 面试官人数
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => form.interviewerCount > 1 && applyInterviewerCount(form.interviewerCount - 1)}
                        className="w-9 h-9 rounded-xl border border-gray-200 flex items-center justify-center hover:bg-gray-50 disabled:opacity-40"
                        disabled={form.interviewerCount <= 1}
                      >
                        <Minus size={16} />
                      </button>
                      <div className="flex gap-1.5">
                        {[1, 2, 3, 4, 5].map(n => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => applyInterviewerCount(n)}
                            className={`w-9 h-9 rounded-xl text-sm font-bold border transition-colors ${
                              form.interviewerCount === n
                                ? 'bg-primary-600 text-white border-primary-600'
                                : 'bg-white text-gray-600 border-gray-200 hover:border-primary-300'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => form.interviewerCount < 5 && applyInterviewerCount(form.interviewerCount + 1)}
                        className="w-9 h-9 rounded-xl border border-gray-200 flex items-center justify-center hover:bg-gray-50 disabled:opacity-40"
                        disabled={form.interviewerCount >= 5}
                      >
                        <Plus size={16} />
                      </button>
                      <span className="text-sm text-gray-500">位面试官将在第三步选择</span>
                    </div>
                  </div>

                  {/* Agenda */}
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-1.5">
                      <ListChecks size={14} /> 面试流程
                      <span className="text-xs text-gray-400 font-normal ml-1">（选择本次面试包含哪些环节）</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {AGENDA_PRESETS.map(item => {
                        const active = form.agenda.includes(item.value)
                        return (
                          <button
                            key={item.value}
                            type="button"
                            onClick={() => toggleAgenda(item.value)}
                            className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-colors ${
                              active
                                ? 'bg-primary-50 border-primary-300 text-primary-800'
                                : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
                            }`}
                          >
                            <span className="text-xl leading-none mt-0.5">{item.icon}</span>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold leading-tight">{item.label}</p>
                              <p className="text-xs text-gray-400 mt-0.5">{item.labelEn} · {item.time}</p>
                            </div>
                            {active && <Check size={14} className="text-primary-600 flex-shrink-0 mt-0.5" />}
                          </button>
                        )
                      })}
                    </div>
                    {form.agenda.length === 0 && (
                      <p className="text-xs text-amber-600 mt-1">请至少选择一个面试环节</p>
                    )}

                    {/* Agenda preview */}
                    {form.agenda.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {form.agenda.map((a, i) => {
                          const preset = AGENDA_PRESETS.find(p => p.value === a)
                          return preset ? (
                            <span key={a} className="inline-flex items-center gap-1 bg-primary-100 text-primary-700 text-xs px-2 py-1 rounded-full">
                              <span className="font-medium text-gray-500">{i + 1}.</span> {preset.icon} {preset.label}
                            </span>
                          ) : null
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-between pt-2">
                    <button onClick={() => setStep(1)} className="btn-secondary">← 上一步</button>
                    <button
                      onClick={() => setStep(3)}
                      disabled={form.agenda.length === 0}
                      className="btn-primary"
                    >
                      下一步 →
                    </button>
                  </div>
                </div>
              )}

              {/* ── Step 3: 面试官团队 ─── */}
              {step === 3 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-bold text-lg text-gray-800">面试官团队</h2>
                    <span className="text-sm text-gray-400">已选 {form.interviewers.length} 位</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {INTERVIEWER_PRESETS.map(p => {
                      const active = form.interviewers.includes(p.role)
                      return (
                        <button
                          key={p.role}
                          type="button"
                          onClick={() => toggleInterviewer(p.role)}
                          className={`flex items-center gap-3 p-4 rounded-xl border text-left transition-colors ${
                            active
                              ? 'bg-primary-50 border-primary-400 text-primary-900'
                              : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
                          }`}
                        >
                          <span className="text-2xl">{p.icon}</span>
                          <div className="flex-1">
                            <p className="font-semibold text-sm">{p.name}</p>
                            <p className="text-xs text-gray-500">{p.labelZh} · {p.label}</p>
                          </div>
                          <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                            active ? 'bg-primary-600 border-primary-600' : 'border-gray-300'
                          }`}>
                            {active && <Check size={11} className="text-white" />}
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  {/* Summary card */}
                  <div className="bg-gray-50 rounded-xl p-4 text-sm space-y-1.5 border border-gray-100">
                    <p className="font-semibold text-gray-700 mb-2">面试摘要</p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-gray-600">
                      <span className="text-gray-400">职位</span>
                      <span className="font-medium truncate">{form.title}</span>
                      <span className="text-gray-400">语言</span>
                      <span>{{ en: 'English', de: 'Deutsch', zh: '中文' }[form.language]}</span>
                      <span className="text-gray-400">时长</span>
                      <span>{form.durationMinutes} 分钟</span>
                      <span className="text-gray-400">面试官</span>
                      <span>{form.interviewers.length} 位</span>
                      <span className="text-gray-400">流程</span>
                      <span>{form.agenda.length} 个环节</span>
                    </div>
                  </div>

                  <div className="flex justify-between pt-2">
                    <button onClick={() => setStep(2)} className="btn-secondary">← 上一步</button>
                    <button
                      onClick={handleCreate}
                      disabled={creating || !step3Valid}
                      className="btn-primary flex items-center gap-2"
                    >
                      {creating ? '准备中…' : '🎙 开始面试'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── Session list ──────────────────────────────────────── */}
          {sessions.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <Video size={48} className="mx-auto mb-3 opacity-30" />
              <p className="font-medium">No interviews yet</p>
              <p className="text-sm mt-1">Start your first virtual interview above</p>
            </div>
          ) : (
            <div className="space-y-3">
              {sessions.map(s => (
                <Link key={s.id} href={`/interview/${s.id}`} className="card flex items-center gap-4 hover:shadow-md transition-shadow">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center font-bold text-lg ${
                    s.overallScore && s.overallScore >= 80 ? 'bg-green-100 text-green-700' :
                    s.overallScore && s.overallScore >= 60 ? 'bg-yellow-100 text-yellow-700' :
                    s.overallScore ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-500'
                  }`}>
                    {s.overallScore ? `${s.overallScore}` : '—'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900 truncate">{s.title}</p>
                    <p className="text-sm text-gray-500 truncate">{s.jobTarget.title} @ {s.jobTarget.companyName}</p>
                  </div>
                  <div className="text-right text-sm text-gray-400 hidden md:block">
                    <p className="capitalize">{s.status}</p>
                    <p>{new Date(s.createdAt).toLocaleDateString()}</p>
                  </div>
                  <ChevronRight size={18} className="text-gray-300 flex-shrink-0" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
