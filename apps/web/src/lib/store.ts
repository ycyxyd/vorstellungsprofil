import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface User {
  id: string
  email: string
  name: string
  language: string
  subscriptionTier: 'free' | 'pro' | 'enterprise'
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
      setAuth: (user, token) => {
        localStorage.setItem('token', token)
        set({ user, token })
      },
      clearAuth: () => {
        localStorage.removeItem('token')
        set({ user: null, token: null })
      },
      isAuthenticated: () => !!get().token,
    }),
    { name: 'interviewace-auth', partialize: state => ({ user: state.user, token: state.token }) }
  )
)

type Language = 'en' | 'de' | 'zh'

interface AppStore {
  language: Language
  setLanguage: (lang: Language) => void
}

export const useAppStore = create<AppStore>()(
  persist(
    set => ({
      language: 'en',
      setLanguage: (language) => set({ language }),
    }),
    { name: 'interviewace-app' }
  )
)
