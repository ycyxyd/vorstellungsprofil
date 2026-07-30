'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuthStore, useAppStore } from '@/lib/store'
import { useTranslation } from '@/lib/i18n'
import type { Language } from '@interviewace/shared'
import {
  LayoutDashboard, User, Briefcase, BookOpen, Video, Settings, LogOut, ChevronRight
} from 'lucide-react'

const navItems = [
  { key: 'nav.dashboard', href: '/dashboard', icon: LayoutDashboard },
  { key: 'nav.profile', href: '/profile', icon: User },
  { key: 'nav.jobs', href: '/jobs', icon: Briefcase },
  { key: 'nav.quiz', href: '/quiz', icon: BookOpen },
  { key: 'nav.interview', href: '/interview', icon: Video },
]

export function Sidebar() {
  const pathname = usePathname()
  const { user, clearAuth } = useAuthStore()
  const { language } = useAppStore()
  const { t } = useTranslation(language as Language)
  const isPro = user?.subscriptionTier !== 'free'

  return (
    <aside className="w-64 min-h-screen bg-white border-r border-gray-100 flex flex-col">
      <div className="px-6 py-5 border-b border-gray-100">
        <Link href="/" className="text-xl font-bold text-primary-900">
          Interview<span className="text-primary-600">Ace</span>
        </Link>
        {!isPro && (
          <Link href="/upgrade" className="mt-2 flex items-center gap-1.5 text-xs bg-amber-50 text-amber-700 border border-amber-200 rounded-lg px-2.5 py-1.5 hover:bg-amber-100 transition-colors">
            <span className="font-semibold">FREE</span>
            <span className="text-amber-500">→ Upgrade to Pro</span>
          </Link>
        )}
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5">
        {navItems.map(item => {
          const Icon = item.icon
          const active = pathname === item.href || pathname.startsWith(item.href + '/')
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                active
                  ? 'bg-primary-50 text-primary-700'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              }`}
            >
              <Icon size={18} />
              {t(item.key)}
              {active && <ChevronRight size={14} className="ml-auto text-primary-400" />}
            </Link>
          )
        })}
      </nav>

      <div className="px-3 py-4 border-t border-gray-100">
        <div className="flex items-center gap-3 px-3 py-2 mb-2">
          <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-bold text-sm">
            {user?.name?.[0]?.toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">{user?.name}</p>
            <p className="text-xs text-gray-400 capitalize">{user?.subscriptionTier}</p>
          </div>
        </div>
        <button
          onClick={clearAuth}
          className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-500 hover:text-red-600 rounded-xl hover:bg-red-50 transition-colors"
        >
          <LogOut size={16} />
          {t('auth.logout')}
        </button>
      </div>
    </aside>
  )
}
