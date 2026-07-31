'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { slideDurationMs } from '@/lib/carousel-timing'

export interface ShowcaseSlide {
  id: string
  eyebrow: string
  title: string
  description: string
  bullets: string[]
  accent: string
}

interface FeatureShowcaseProps {
  slides: ShowcaseSlide[]
  /**
   * Off by default and deliberately so: NN/g's carousel research found ~1% of users interact with
   * slide 1 and <0.5% with anything after it, and that auto-rotation actively causes users to miss
   * content ("banner blindness"). When enabled, this honours prefers-reduced-motion, pauses on
   * hover/focus, and paces slides by NN/g's ~1 second per 3 words guideline rather than a flat
   * 3-5s timer. See docs/02-COMPETITOR-ALGORITHM-RESEARCH.md §5.
   */
  autoAdvance?: boolean
}

export function FeatureShowcase({ slides, autoAdvance = false }: FeatureShowcaseProps) {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(query.matches)
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  const rotating = autoAdvance && !paused && !reducedMotion && slides.length > 1

  useEffect(() => {
    if (!rotating) return
    const s = slides[active]
    const timer = setTimeout(
      () => setActive(i => (i + 1) % slides.length),
      slideDurationMs([s.title, s.description, ...s.bullets])
    )
    return () => clearTimeout(timer)
  }, [rotating, active, slides])

  // Arrow keys move between tabs, matching the WAI-ARIA tabs pattern users expect.
  const onKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const next = e.key === 'ArrowRight'
      ? (active + 1) % slides.length
      : (active - 1 + slides.length) % slides.length
    setActive(next)
    tabRefs.current[next]?.focus()
  }, [active, slides.length])

  const slide = slides[active]

  return (
    <section
      className="max-w-5xl mx-auto px-8 py-16"
      aria-roledescription="carousel"
      aria-label="Product features"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div role="tablist" aria-label="Feature categories" onKeyDown={onKeyDown} className="flex flex-wrap gap-2 justify-center mb-8">
        {slides.map((s, i) => (
          <button
            key={s.id}
            ref={el => { tabRefs.current[i] = el }}
            role="tab"
            id={`showcase-tab-${s.id}`}
            aria-selected={i === active}
            aria-controls={`showcase-panel-${s.id}`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
              i === active
                ? 'bg-white text-primary-900 shadow-lg'
                : 'bg-primary-800/40 text-primary-100 border border-primary-700 hover:bg-primary-800/70'
            }`}
          >
            {s.eyebrow}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`showcase-panel-${slide.id}`}
        aria-labelledby={`showcase-tab-${slide.id}`}
        className="bg-primary-800/50 border border-primary-700 rounded-3xl p-8 md:p-12"
      >
        <div className="grid md:grid-cols-2 gap-8 items-center">
          <div>
            <div className={`inline-block text-xs font-bold tracking-wide uppercase px-3 py-1 rounded-full mb-4 ${slide.accent}`}>
              {slide.eyebrow}
            </div>
            <h3 className="text-3xl font-extrabold mb-4 leading-tight">{slide.title}</h3>
            <p className="text-primary-100 leading-relaxed">{slide.description}</p>
          </div>
          <ul className="space-y-3">
            {slide.bullets.map(b => (
              <li key={b} className="flex items-start gap-3 text-primary-100">
                <span className="text-primary-300 mt-0.5" aria-hidden="true">✓</span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        Slide {active + 1} of {slides.length}: {slide.title}
      </p>
    </section>
  )
}
