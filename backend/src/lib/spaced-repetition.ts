export interface ReviewState {
  easeFactor: number
  intervalDays: number
  repetitions: number
}

export interface ReviewResult extends ReviewState {
  nextReviewAt: Date
}

export const DEFAULT_REVIEW_STATE: ReviewState = { easeFactor: 2.5, intervalDays: 0, repetitions: 0 }

const MIN_EASE_FACTOR = 1.3

// Classic SM-2 (SuperMemo-2) spaced repetition scheduler — the default engine behind decades of
// flashcard apps, chosen here because it's public-domain, simple, and a large upgrade over the
// pure-random question ordering it replaces. See docs/02-COMPETITOR-ALGORITHM-RESEARCH.md §3d.
export function scheduleNextReview(state: ReviewState, quality: number, now: Date = new Date()): ReviewResult {
  const q = Math.max(0, Math.min(5, quality))
  let { easeFactor, intervalDays, repetitions } = state

  if (q < 3) {
    // Wrong / weak recall resets the schedule — see the question again tomorrow.
    repetitions = 0
    intervalDays = 1
  } else {
    repetitions += 1
    if (repetitions === 1) intervalDays = 1
    else if (repetitions === 2) intervalDays = 6
    else intervalDays = Math.round(intervalDays * easeFactor)
  }

  easeFactor = Math.max(MIN_EASE_FACTOR, easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))

  const nextReviewAt = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000)
  return { easeFactor, intervalDays, repetitions, nextReviewAt }
}

// quiz.ts scores answers 0-10 (aiScore); SM-2's quality scale is 0-5.
export function aiScoreToQuality(aiScore: number): number {
  return Math.round(Math.max(0, Math.min(10, aiScore)) / 2)
}
