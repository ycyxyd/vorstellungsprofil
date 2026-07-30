'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/lib/store'
import { PageLoader } from './LoadingSpinner'

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const { token } = useAuthStore()
  // Wait for Zustand persist to rehydrate from localStorage before redirecting.
  // Without this, full-page navigations (page.goto) always redirect to /login
  // because SSR renders with token=null before localStorage is read.
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (hydrated && !token) router.replace('/login')
  }, [hydrated, token, router])

  if (!hydrated || !token) return <PageLoader />
  return <>{children}</>
}
