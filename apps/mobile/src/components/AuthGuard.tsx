import React from 'react'
import { Redirect } from 'expo-router'
import { useAuthStore, useHasHydrated } from '../lib/store'
import { PageLoader } from './LoadingSpinner'

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const hydrated = useHasHydrated()
  const token = useAuthStore(s => s.token)

  if (!hydrated) return <PageLoader />
  if (!token) return <Redirect href="/login" />
  return <>{children}</>
}
