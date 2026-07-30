import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import * as SecureStore from 'expo-secure-store'
import type { Language, User } from '@interviewace/shared'

const secureStoreAdapter: StateStorage = {
  getItem: async name => (await SecureStore.getItemAsync(name)) ?? null,
  setItem: async (name, value) => { await SecureStore.setItemAsync(name, value) },
  removeItem: async name => { await SecureStore.deleteItemAsync(name) },
}

interface AuthStore {
  user: User | null
  token: string | null
  setAuth: (user: User, token: string) => void
  clearAuth: () => void
  isAuthenticated: () => boolean
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      setAuth: (user, token) => set({ user, token }),
      clearAuth: () => set({ user: null, token: null }),
      isAuthenticated: () => !!get().token,
    }),
    {
      name: 'interviewace-auth',
      storage: createJSONStorage(() => secureStoreAdapter),
      partialize: state => ({ user: state.user, token: state.token }),
    }
  )
)

// SecureStore reads are async, so the store starts empty and fills in a moment later — screens
// that gate on auth must wait for this before deciding to redirect, or they'll bounce a logged-in
// user to /login on every cold start.
export function useHasHydrated() {
  const [hydrated, setHydrated] = useState(useAuthStore.persist.hasHydrated())
  useEffect(() => {
    setHydrated(useAuthStore.persist.hasHydrated())
    return useAuthStore.persist.onFinishHydration(() => setHydrated(true))
  }, [])
  return hydrated
}

interface AppStore {
  language: Language
  setLanguage: (lang: Language) => void
}

export const useAppStore = create<AppStore>()(
  persist(
    set => ({
      language: 'en',
      setLanguage: language => set({ language }),
    }),
    { name: 'interviewace-app', storage: createJSONStorage(() => secureStoreAdapter) }
  )
)
