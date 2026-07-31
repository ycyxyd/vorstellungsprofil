import { describe, expect, it } from 'vitest'
import { computeStarMethodUsage, computeTimeManagement, countFillerWords, countSessionFillerWords } from './interview-metrics'
import type { ConversationTurn, STARBreakdown } from '@interviewace/shared'

function turn(speaker: 'interviewer' | 'candidate', text: string, timestamp: string): ConversationTurn {
  return { id: `${speaker}-${timestamp}`, sessionId: 's1', roundIndex: 0, speaker, text, timestamp: new Date(timestamp) }
}

describe('computeTimeManagement', () => {
  it('computes average duration from real gaps between interviewer questions and candidate replies', () => {
    const transcript = [
      turn('interviewer', 'Q1', '2026-01-01T10:00:00Z'),
      turn('candidate', 'A1', '2026-01-01T10:00:30Z'), // 30s
      turn('interviewer', 'Q2', '2026-01-01T10:01:00Z'),
      turn('candidate', 'A2', '2026-01-01T10:01:50Z'), // 50s
    ]
    const result = computeTimeManagement(transcript)
    expect(result.averageAnswerDuration).toBe(40)
    expect(result.tooShortAnswers).toBe(0)
    expect(result.tooLongAnswers).toBe(0)
  })

  it('flags answers under 15s as too short and over 300s as too long', () => {
    const transcript = [
      turn('interviewer', 'Q1', '2026-01-01T10:00:00Z'),
      turn('candidate', 'A1', '2026-01-01T10:00:05Z'), // 5s -> too short
      turn('interviewer', 'Q2', '2026-01-01T10:01:00Z'),
      turn('candidate', 'A2', '2026-01-01T10:07:00Z'), // 360s -> too long
    ]
    const result = computeTimeManagement(transcript)
    expect(result.tooShortAnswers).toBe(1)
    expect(result.tooLongAnswers).toBe(1)
  })

  it('excludes implausible gaps (e.g. app left idle) from the average', () => {
    const transcript = [
      turn('interviewer', 'Q1', '2026-01-01T10:00:00Z'),
      turn('candidate', 'A1', '2026-01-01T12:00:00Z'), // 2 hours — clearly idle time, not answer time
    ]
    const result = computeTimeManagement(transcript)
    expect(result.averageAnswerDuration).toBe(0)
  })

  it('returns zeroes for a transcript with no candidate replies yet', () => {
    const result = computeTimeManagement([turn('interviewer', 'Q1', '2026-01-01T10:00:00Z')])
    expect(result.averageAnswerDuration).toBe(0)
    expect(result.tooShortAnswers).toBe(0)
  })
})

describe('countFillerWords', () => {
  it('counts English filler words with word-boundary matching', () => {
    expect(countFillerWords('Um, so like, I basically did the thing', 'en')).toBe(3) // um, like, basically
  })

  it('does not match filler words inside unrelated words (word boundary)', () => {
    // "like" should not match inside "likely" or "unlike"
    expect(countFillerWords('I unlikely would likely do that', 'en')).toBe(0)
  })

  it('counts German filler words', () => {
    expect(countFillerWords('Also, ähm, ich habe das halt so gemacht', 'de')).toBe(3) // also, ähm, halt
  })

  it('counts Chinese filler words via substring matching', () => {
    // "这个" appears twice, "呃" once = 3 filler occurrences.
    expect(countFillerWords('这个，呃，我觉得这个方案不错', 'zh')).toBe(3)
  })

  it('returns 0 for clean text with no filler words', () => {
    expect(countFillerWords('I led a team of five engineers and shipped the feature on time.', 'en')).toBe(0)
  })
})

describe('countSessionFillerWords', () => {
  it('sums filler words only across candidate turns, ignoring interviewer text', () => {
    const transcript = [
      turn('interviewer', 'So, um, tell me about yourself', '2026-01-01T10:00:00Z'), // interviewer fillers ignored
      turn('candidate', 'Um, I basically led the project', '2026-01-01T10:00:30Z'), // 2 fillers
      turn('candidate', 'It went well', '2026-01-01T10:01:00Z'), // 0 fillers
    ]
    expect(countSessionFillerWords(transcript, 'en')).toBe(2)
  })
})

describe('computeStarMethodUsage', () => {
  const full: STARBreakdown = {
    situation: { present: true, specific: true },
    task: { present: true, clear: true },
    action: { present: true, ownContribution: true },
    result: { present: true, quantified: true },
  }
  const empty: STARBreakdown = {
    situation: { present: false, specific: false },
    task: { present: false, clear: false },
    action: { present: false, ownContribution: false },
    result: { present: false, quantified: false },
  }

  it('scores 100 when all 8 rubric flags are true', () => {
    expect(computeStarMethodUsage(full)).toBe(100)
  })

  it('scores 0 when all 8 rubric flags are false', () => {
    expect(computeStarMethodUsage(empty)).toBe(0)
  })

  it('scores partial credit proportionally — 4 of 8 flags true is 50', () => {
    const partial: STARBreakdown = {
      situation: { present: true, specific: true },
      task: { present: true, clear: true },
      action: { present: false, ownContribution: false },
      result: { present: false, quantified: false },
    }
    expect(computeStarMethodUsage(partial)).toBe(50)
  })
})
