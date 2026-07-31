import { describe, expect, it } from 'vitest'
import { countWords, MIN_SLIDE_MS, MS_PER_WORD, slideDurationMs } from './carousel-timing'

describe('countWords', () => {
  it('counts whitespace-separated words', () => {
    expect(countWords('one two three')).toBe(3)
  })

  it('collapses irregular whitespace rather than counting empty tokens', () => {
    expect(countWords('  one   two  ')).toBe(2)
  })

  it('returns 0 for empty or whitespace-only text', () => {
    expect(countWords('')).toBe(0)
    expect(countWords('   ')).toBe(0)
  })
})

describe('slideDurationMs', () => {
  it('enforces a minimum dwell time so short slides are still readable', () => {
    expect(slideDurationMs(['Two words'])).toBe(MIN_SLIDE_MS)
  })

  it('scales with word count at NN/g 1-second-per-3-words above the minimum', () => {
    // 60 words * (1000/3) = 20000ms, comfortably above the 4s floor.
    const sixtyWords = Array.from({ length: 60 }, () => 'word').join(' ')
    expect(slideDurationMs([sixtyWords])).toBe(60 * MS_PER_WORD)
  })

  it('sums word counts across all text segments of a slide', () => {
    const thirty = Array.from({ length: 30 }, () => 'word').join(' ')
    expect(slideDurationMs([thirty, thirty])).toBe(60 * MS_PER_WORD)
  })
})
