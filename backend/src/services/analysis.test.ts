import { beforeEach, describe, expect, it, vi } from 'vitest'
import { analyzeProfileForJob } from './analysis'

const mockEmbed = vi.fn()
const mockComplete = vi.fn()

vi.mock('./ai', () => ({
  getAIProvider: () => ({ embed: mockEmbed, complete: mockComplete }),
}))

describe('analyzeProfileForJob', () => {
  beforeEach(() => {
    mockEmbed.mockReset()
    mockComplete.mockReset()
  })

  it('computes overallScore deterministically from embeddings + keyword coverage, not from the LLM', async () => {
    mockEmbed
      .mockResolvedValueOnce([1, 0, 0]) // profile embedding
      .mockResolvedValueOnce([1, 0, 0]) // job embedding — identical vector, similarity 1
    mockComplete.mockResolvedValue(JSON.stringify({
      technicalFit: 999, // deliberately nonsensical, to prove the LLM can't override overallScore
      culturalFit: 80,
      experienceFit: 70,
      strengthSummary: 'Strong fit.',
      gapSummary: 'No major gaps.',
      strengthAreas: ['React'],
      recommendedFocusAreas: ['System design'],
      studyPlanSuggestions: ['Practice system design'],
    }))

    const result = await analyzeProfileForJob({
      profileText: 'Five years of React and TypeScript experience.',
      jobTitle: 'Frontend Engineer',
      jobDescription: 'Build UI with React and TypeScript.',
      jobRequirements: ['React experience', 'TypeScript experience'],
      companyName: 'Acme',
    })

    expect(result.overallScore).toBe(100)
    expect(result.keywordsToHighlight).toEqual(['React experience', 'TypeScript experience'])
    expect(result.gapAreas).toEqual([])
    expect(result.technicalFit).toBe(999) // LLM narrative fields still pass through untouched
  })

  it('falls back to the semantic score alone when there are no stated requirements', async () => {
    mockEmbed
      .mockResolvedValueOnce([1, 0])
      .mockResolvedValueOnce([0, 1]) // orthogonal — similarity 0
    mockComplete.mockResolvedValue(JSON.stringify({
      technicalFit: 50, culturalFit: 50, experienceFit: 50,
      strengthSummary: '', gapSummary: '', strengthAreas: [],
      recommendedFocusAreas: [], studyPlanSuggestions: [],
    }))

    const result = await analyzeProfileForJob({
      profileText: 'Some profile',
      jobTitle: 'Role',
      jobDescription: 'Desc',
      jobRequirements: [],
      companyName: 'Acme',
    })

    expect(result.overallScore).toBe(0)
    expect(result.keywordsToHighlight).toEqual([])
    expect(result.gapAreas).toEqual([])
  })

  it('throws when the LLM narrative response is not valid JSON', async () => {
    mockEmbed.mockResolvedValue([1, 0])
    mockComplete.mockResolvedValue('not json')

    await expect(analyzeProfileForJob({
      profileText: 'x', jobTitle: 'y', jobDescription: 'z',
      jobRequirements: [], companyName: 'Acme',
    })).rejects.toThrow('Failed to parse AI analysis response')
  })
})
