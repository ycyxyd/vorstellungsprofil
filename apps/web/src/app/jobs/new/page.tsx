'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Sidebar } from '@/components/ui/Sidebar'
import { AuthGuard } from '@/components/ui/AuthGuard'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useToast } from '@/components/ui/Toast'
import { jobsApi } from '@/lib/api'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowLeft, Plus, X, Globe } from 'lucide-react'
import Link from 'next/link'

const schema = z.object({
  title: z.string().min(2, 'Job title required'),
  domain: z.string(),
  description: z.string().min(20, 'Please provide a detailed job description (min 20 chars)'),
  companyName: z.string().min(1, 'Company name required'),
  companyUrl: z.string().url('Must be a valid URL').optional().or(z.literal('')),
})
type Form = z.infer<typeof schema>

const DOMAINS = [
  { value: 'software_engineering', label: 'Software Engineering' },
  { value: 'data_science', label: 'Data Science / AI' },
  { value: 'product_management', label: 'Product Management' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'sales', label: 'Sales' },
  { value: 'finance', label: 'Finance / Accounting' },
  { value: 'hr', label: 'Human Resources' },
  { value: 'operations', label: 'Operations' },
  { value: 'design', label: 'Design / UX' },
  { value: 'consulting', label: 'Consulting' },
  { value: 'healthcare', label: 'Healthcare' },
  { value: 'legal', label: 'Legal' },
  { value: 'education', label: 'Education' },
  { value: 'other', label: 'Other' },
]

export default function NewJobPage() {
  return <AuthGuard><NewJobForm /></AuthGuard>
}

function NewJobForm() {
  const router = useRouter()
  const { toast } = useToast()
  const [requirements, setRequirements] = useState<string[]>([])
  const [reqInput, setReqInput] = useState('')

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { domain: 'other' },
  })

  const addReq = () => {
    if (reqInput.trim() && !requirements.includes(reqInput.trim())) {
      setRequirements(r => [...r, reqInput.trim()])
      setReqInput('')
    }
  }

  const onSubmit = async (data: Form) => {
    try {
      const job = await jobsApi.create({
        ...data,
        companyUrl: data.companyUrl || undefined,
        requirements,
      })
      const jobId = (job.data as { id: string }).id
      toast('success', 'Job target created! AI analysis running in background…')
      router.push(`/jobs/${jobId}`)
      // Generate questions in background after navigation
      jobsApi.generateQuestions(jobId, 40).catch(() => {})
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } } }
      toast('error', err.response?.data?.error || 'Failed to create job target')
    }
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 p-8 overflow-y-auto">
        <div className="max-w-2xl mx-auto">
          <div className="mb-6 flex items-center gap-3">
            <Link href="/jobs" className="p-2 hover:bg-gray-100 rounded-lg transition-colors" aria-label="Back">
              <ArrowLeft size={20} />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Add Job Target</h1>
              <p className="text-sm text-gray-500 mt-0.5">AI will analyze your fit and generate tailored questions</p>
            </div>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <div className="card space-y-4">
              <h2 className="font-semibold text-gray-800">Job Details</h2>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-gray-700 mb-1 block">Job Title *</label>
                  <input {...register('title')} className="input" placeholder="e.g. Senior Product Manager" />
                  {errors.title && <p className="text-red-500 text-xs mt-1">{errors.title.message}</p>}
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700 mb-1 block">Domain *</label>
                  <select {...register('domain')} className="input">
                    {DOMAINS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700 mb-1 block">Job Description *</label>
                <textarea
                  {...register('description')}
                  rows={8}
                  className="input resize-y text-sm"
                  placeholder="Paste the full job description here. The more detail, the better your interview questions will be…"
                />
                {errors.description && <p className="text-red-500 text-xs mt-1">{errors.description.message}</p>}
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700 mb-1 block">Key Requirements</label>
                <div className="flex gap-2 mb-2">
                  <input
                    value={reqInput}
                    onChange={e => setReqInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addReq() } }}
                    placeholder="e.g. 5 years Python experience (Enter to add)"
                    className="input flex-1 text-sm"
                  />
                  <button type="button" onClick={addReq} className="btn-secondary">
                    <Plus size={16} />
                  </button>
                </div>
                {requirements.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {requirements.map(r => (
                      <span key={r} className="flex items-center gap-1 bg-primary-50 text-primary-700 text-xs px-2.5 py-1 rounded-full">
                        {r}
                        <button type="button" onClick={() => setRequirements(rs => rs.filter(x => x !== r))} aria-label="Remove">
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="card space-y-4">
              <h2 className="font-semibold text-gray-800">Company Info</h2>

              <div>
                <label className="text-sm font-medium text-gray-700 mb-1 block">Company Name *</label>
                <input {...register('companyName')} className="input" placeholder="e.g. Siemens AG" />
                {errors.companyName && <p className="text-red-500 text-xs mt-1">{errors.companyName.message}</p>}
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700 mb-1 block flex items-center gap-1">
                  <Globe size={14} /> Company Website (optional)
                </label>
                <input {...register('companyUrl')} type="url" className="input" placeholder="https://company.com — AI will scrape company info" />
                {errors.companyUrl && <p className="text-red-500 text-xs mt-1">{errors.companyUrl.message}</p>}
                <p className="text-xs text-gray-400 mt-1">AI will read the website to understand company culture and values</p>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-primary w-full py-3.5 text-base flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <><LoadingSpinner size={18} /> Creating…</>
              ) : (
                '→ Create Job Target & Generate Questions'
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}
