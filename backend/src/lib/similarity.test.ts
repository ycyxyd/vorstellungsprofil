import { describe, expect, it } from 'vitest'
import { cosineSimilarity, keywordCoverage } from './similarity'

describe('cosineSimilarity', () => {
  it('returns 1 for identical vectors', () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBeCloseTo(1)
  })

  it('returns 0 for orthogonal vectors', () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0)
  })

  it('returns -1 for opposite vectors', () => {
    expect(cosineSimilarity([1, 2], [-1, -2])).toBeCloseTo(-1)
  })

  it('returns 0 for mismatched or empty vectors instead of throwing', () => {
    expect(cosineSimilarity([], [])).toBe(0)
    expect(cosineSimilarity([1, 2], [1, 2, 3])).toBe(0)
  })

  it('returns 0 when either vector is all zeros', () => {
    expect(cosineSimilarity([0, 0], [1, 2])).toBe(0)
  })
})

describe('keywordCoverage', () => {
  it('matches a requirement when most of its key terms appear in the text', () => {
    const result = keywordCoverage(
      ['5+ years of React experience', 'Strong TypeScript skills'],
      'I have six years of React experience and strong TypeScript skills.'
    )
    expect(result.matched).toEqual(['5+ years of React experience', 'Strong TypeScript skills'])
    expect(result.missing).toEqual([])
    expect(result.ratio).toBe(1)
  })

  it('marks a requirement as missing when its key terms are absent', () => {
    const result = keywordCoverage(
      ['Experience with Kubernetes and Terraform'],
      'I mostly write frontend React components.'
    )
    expect(result.matched).toEqual([])
    expect(result.missing).toEqual(['Experience with Kubernetes and Terraform'])
    expect(result.ratio).toBe(0)
  })

  it('returns a ratio of 0 for an empty requirements list', () => {
    expect(keywordCoverage([], 'anything').ratio).toBe(0)
  })

  it('is case-insensitive', () => {
    const result = keywordCoverage(['GraphQL API design'], 'Five years of GraphQL API design experience.')
    expect(result.matched).toEqual(['GraphQL API design'])
  })

  it('does not stem words — plural/gerund variants of a key term count as a miss', () => {
    // Documents current, intentionally simple behavior: no stemming, so "APIs" != "API".
    const result = keywordCoverage(['GraphQL API design'], 'Five years designing graphql apis.')
    expect(result.matched).toEqual([])
  })
})
