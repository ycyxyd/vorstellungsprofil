const STOPWORDS = new Set([
  'a', 'an', 'the', 'of', 'in', 'on', 'for', 'with', 'and', 'or', 'to', 'is', 'are',
  'be', 'this', 'that', 'as', 'at', 'by', 'from', 'into', 'your', 'you', 'we', 'our',
])

function significantWords(phrase: string): string[] {
  return phrase
    .toLowerCase()
    // Keep +/# so "C++"/"C#" survive as tokens; everything else (including sentence-ending
    // periods, which would otherwise glue onto the last word of a sentence) becomes a space.
    .replace(/[^a-z0-9äöüßàéèê+#\s]/gi, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3 && !STOPWORDS.has(w))
}

// A requirement counts as "matched" once most of its key terms show up in the
// candidate's text — exact-phrase matching almost never hits on real job postings.
export const KEYWORD_MATCH_THRESHOLD = 0.6

export interface KeywordCoverage {
  matched: string[]
  missing: string[]
  ratio: number
}

export function keywordCoverage(requirements: string[], text: string): KeywordCoverage {
  const textWords = new Set(significantWords(text))
  const matched: string[] = []
  const missing: string[] = []

  for (const requirement of requirements) {
    const words = significantWords(requirement)
    if (words.length === 0) continue
    const hits = words.filter(w => textWords.has(w)).length
    if (hits / words.length >= KEYWORD_MATCH_THRESHOLD) matched.push(requirement)
    else missing.push(requirement)
  }

  const total = matched.length + missing.length
  return { matched, missing, ratio: total === 0 ? 0 : matched.length / total }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0

  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }
  if (normA === 0 || normB === 0) return 0

  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}
