'use client'

import { useAppStore } from '@/lib/store'
import { useHydrated } from '@/lib/useHydrated'
import type { Language } from '@interviewace/shared'

const LANGUAGES: Array<{ value: Language; label: string; aria: string }> = [
  { value: 'en', label: 'EN', aria: 'English' },
  { value: 'de', label: 'DE', aria: 'Deutsch' },
  { value: 'zh', label: '中文', aria: '中文' },
]

/**
 * Replaces the three static <span>EN / DE / 中文</span> that looked clickable but were not
 * wired to anything.
 *
 * `language` comes from persisted storage, so it differs between server and client on first
 * paint — render the default until hydration to avoid a mismatch.
 */
export function LanguageSwitcher({ variant = 'light' }: { variant?: 'light' | 'dark' }) {
  const language = useAppStore(s => s.language)
  const setLanguage = useAppStore(s => s.setLanguage)
  const hydrated = useHydrated()
  const active = hydrated ? language : 'en'

  const base = variant === 'light'
    ? { on: 'bg-white/20 text-white', off: 'text-primary-200 hover:text-white' }
    : { on: 'bg-primary-100 text-primary-800', off: 'text-gray-500 hover:text-gray-900' }

  return (
    <div role="group" aria-label="Language" className="flex items-center gap-0.5 text-sm">
      {LANGUAGES.map(lang => {
        const isActive = active === lang.value
        return (
          <button
            key={lang.value}
            type="button"
            onClick={() => setLanguage(lang.value)}
            aria-label={lang.aria}
            aria-current={isActive ? 'true' : undefined}
            className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${isActive ? base.on : base.off}`}
          >
            {lang.label}
          </button>
        )
      })}
    </div>
  )
}
