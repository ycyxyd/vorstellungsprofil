import type { ConversationTurn, STARBreakdown } from '@interviewace/shared'

export interface TimeManagementMetrics {
  averageAnswerDuration: number
  tooShortAnswers: number
  tooLongAnswers: number
}

// Sanity bounds: a "duration" outside this range almost certainly means the candidate left the
// app idle rather than actually spent that long composing an answer, so we exclude it from the
// average instead of letting one outlier skew the whole session's numbers.
const MIN_PLAUSIBLE_SECONDS = 1
const MAX_PLAUSIBLE_SECONDS = 1800
const TOO_SHORT_THRESHOLD = 15
const TOO_LONG_THRESHOLD = 300

// Real elapsed time between an interviewer's question and the candidate's reply, computed from
// the timestamps already stored on each turn — replaces the previous LLM "estimate the seconds"
// prompt, which had no actual timing signal to work from. See docs/02-COMPETITOR-ALGORITHM-RESEARCH.md §3c.
export function computeTimeManagement(transcript: ConversationTurn[]): TimeManagementMetrics {
  const durations: number[] = []

  for (let i = 1; i < transcript.length; i++) {
    const turn = transcript[i]
    const prev = transcript[i - 1]
    if (turn.speaker !== 'candidate' || prev.speaker !== 'interviewer') continue

    const seconds = (new Date(turn.timestamp).getTime() - new Date(prev.timestamp).getTime()) / 1000
    if (seconds >= MIN_PLAUSIBLE_SECONDS && seconds <= MAX_PLAUSIBLE_SECONDS) durations.push(seconds)
  }

  const averageAnswerDuration = durations.length
    ? Math.round(durations.reduce((sum, d) => sum + d, 0) / durations.length)
    : 0

  return {
    averageAnswerDuration,
    tooShortAnswers: durations.filter(d => d < TOO_SHORT_THRESHOLD).length,
    tooLongAnswers: durations.filter(d => d > TOO_LONG_THRESHOLD).length,
  }
}

const FILLER_WORDS: Record<string, string[]> = {
  en: ['um', 'uh', 'erm', 'like', 'you know', 'sort of', 'kind of', 'basically', 'actually', 'i mean'],
  de: ['äh', 'ähm', 'also', 'halt', 'quasi', 'sozusagen', 'irgendwie'],
  zh: ['这个', '那个', '呃', '就是说', '嗯', '然后呢'],
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// JS regex \b is ASCII-only (based on \w = [A-Za-z0-9_]), so it silently fails to find a boundary
// next to non-ASCII letters — "\bähm\b" never matches "ähm" because 'ä' itself doesn't count as a
// word character, so no word/non-word transition exists right before it. Lookaround against an
// explicit character class (including äöüß) sidesteps that instead of relying on \b.
const WORD_CHAR_CLASS = 'a-z0-9äöüß'

function countWordMatches(text: string, word: string): number {
  const re = new RegExp(`(?<![${WORD_CHAR_CLASS}])${escapeRegExp(word)}(?![${WORD_CHAR_CLASS}])`, 'gi')
  return text.match(re)?.length || 0
}

// Deterministic filler-word count on the candidate's actual answer text — no LLM call needed,
// cheaper and reproducible unlike asking a model to "judge fluency" for this specific signal.
// Chinese filler words aren't whitespace-delimited, so word-boundary matching (used for en/de)
// doesn't apply there; we fall back to plain substring counting for zh.
export function countFillerWords(text: string, language: string): number {
  const words = FILLER_WORDS[language] || FILLER_WORDS.en
  const lower = text.toLowerCase()

  if (language === 'zh') {
    return words.reduce((count, w) => count + (lower.split(w).length - 1), 0)
  }

  return words.reduce((count, w) => count + countWordMatches(lower, w), 0)
}

// Sum of filler words across every candidate turn in the session.
export function countSessionFillerWords(transcript: ConversationTurn[], language: string): number {
  return transcript
    .filter(t => t.speaker === 'candidate')
    .reduce((count, t) => count + countFillerWords(t.text, language), 0)
}

// starMethodUsage is derived from the rubric, not asked of the LLM as a separate number — 8 flags,
// each worth 12.5 points, so a fully-present-and-specific answer scores 100.
export function computeStarMethodUsage(breakdown: STARBreakdown): number {
  const flags = [
    breakdown.situation.present, breakdown.situation.specific,
    breakdown.task.present, breakdown.task.clear,
    breakdown.action.present, breakdown.action.ownContribution,
    breakdown.result.present, breakdown.result.quantified,
  ]
  const trueCount = flags.filter(Boolean).length
  return Math.round((trueCount / flags.length) * 100)
}
