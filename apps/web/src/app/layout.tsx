import type { Metadata, Viewport } from 'next'
import './globals.css'
import { ToastProvider } from '@/components/ui/Toast'

export const metadata: Metadata = {
  title: 'InterviewAce – AI Interview Coach',
  description: 'Master your interview with AI-powered coaching in English, German, and Chinese. 900+ questions, virtual interview panel, instant feedback.',
  keywords: 'interview preparation, AI interview coach, mock interview, job interview practice',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-slate-50 antialiased">
        <ToastProvider>
          {children}
        </ToastProvider>
      </body>
    </html>
  )
}
