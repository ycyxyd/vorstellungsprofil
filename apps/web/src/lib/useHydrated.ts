'use client'

import { useEffect, useState } from 'react'

/**
 * True only after the client has mounted.
 *
 * Anything whose value differs between server and client — persisted Zustand state (auth token,
 * language preference), localStorage, window — must not influence the FIRST client render, or
 * React throws a hydration mismatch: the server HTML says "logged out" while the client
 * immediately renders "logged in".
 *
 * Render the server-safe branch until this returns true.
 */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => setHydrated(true), [])
  return hydrated
}
