import { describe, expect, it } from 'vitest'
import { aiScoreToQuality, DEFAULT_REVIEW_STATE, scheduleNextReview } from './spaced-repetition'

const NOW = new Date('2026-01-01T00:00:00Z')
const day = (n: number) => new Date(NOW.getTime() + n * 24 * 60 * 60 * 1000)

describe('scheduleNextReview', () => {
  it('schedules the first correct review 1 day out and bumps easeFactor for a perfect answer', () => {
    const result = scheduleNextReview(DEFAULT_REVIEW_STATE, 5, NOW)
    expect(result.repetitions).toBe(1)
    expect(result.intervalDays).toBe(1)
    expect(result.easeFactor).toBeCloseTo(2.6, 5) // 2.5 + 0.1 for a perfect (q=5) answer
    expect(result.nextReviewAt).toEqual(day(1))
  })

  it('schedules the second correct review 6 days out per the SM-2 fixed schedule', () => {
    const afterFirst = scheduleNextReview(DEFAULT_REVIEW_STATE, 5, NOW)
    const afterSecond = scheduleNextReview(afterFirst, 5, NOW)
    expect(afterSecond.repetitions).toBe(2)
    expect(afterSecond.intervalDays).toBe(6)
    expect(afterSecond.easeFactor).toBeCloseTo(2.7, 5)
  })

  it('scales the interval by easeFactor from the third correct review onward', () => {
    const s1 = scheduleNextReview(DEFAULT_REVIEW_STATE, 5, NOW)
    const s2 = scheduleNextReview(s1, 5, NOW)
    const s3 = scheduleNextReview(s2, 5, NOW)
    expect(s3.repetitions).toBe(3)
    expect(s3.intervalDays).toBe(Math.round(s2.intervalDays * s2.easeFactor)) // round(6 * 2.7) = 16
    expect(s3.intervalDays).toBe(16)
  })

  it('resets repetitions and interval to 1 day on a weak/incorrect answer (quality < 3)', () => {
    const strong = scheduleNextReview(scheduleNextReview(DEFAULT_REVIEW_STATE, 5, NOW), 5, NOW) // repetitions=2
    const afterMiss = scheduleNextReview(strong, 1, NOW)
    expect(afterMiss.repetitions).toBe(0)
    expect(afterMiss.intervalDays).toBe(1)
  })

  it('never lets easeFactor drop below the 1.3 floor even after repeated poor answers', () => {
    let state = DEFAULT_REVIEW_STATE
    for (let i = 0; i < 20; i++) state = scheduleNextReview(state, 0, NOW)
    expect(state.easeFactor).toBeGreaterThanOrEqual(1.3)
  })

  it('clamps out-of-range quality values into the valid 0-5 band', () => {
    const tooHigh = scheduleNextReview(DEFAULT_REVIEW_STATE, 10, NOW)
    const clampedHigh = scheduleNextReview(DEFAULT_REVIEW_STATE, 5, NOW)
    expect(tooHigh).toEqual(clampedHigh)

    const tooLow = scheduleNextReview(DEFAULT_REVIEW_STATE, -3, NOW)
    const clampedLow = scheduleNextReview(DEFAULT_REVIEW_STATE, 0, NOW)
    expect(tooLow).toEqual(clampedLow)
  })
})

describe('aiScoreToQuality', () => {
  it('maps the 0-10 aiScore scale onto SM-2s 0-5 quality scale', () => {
    expect(aiScoreToQuality(10)).toBe(5)
    expect(aiScoreToQuality(0)).toBe(0)
    expect(aiScoreToQuality(8)).toBe(4)
  })

  it('clamps out-of-range aiScore values', () => {
    expect(aiScoreToQuality(15)).toBe(5)
    expect(aiScoreToQuality(-5)).toBe(0)
  })
})
