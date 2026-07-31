// NN/g's carousel guidance is ~1 second of dwell time per 3 words, rather than the common flat
// 3-5s timer that cuts readers off mid-sentence. Kept as a pure function so the pacing rule is
// unit-testable independently of the component.
// See docs/02-COMPETITOR-ALGORITHM-RESEARCH.md §5.
export const MS_PER_WORD = 1000 / 3
export const MIN_SLIDE_MS = 4000

export function countWords(text: string): number {
  const trimmed = text.trim()
  return trimmed === '' ? 0 : trimmed.split(/\s+/).length
}

export function slideDurationMs(texts: string[]): number {
  const words = countWords(texts.join(' '))
  return Math.max(MIN_SLIDE_MS, words * MS_PER_WORD)
}
