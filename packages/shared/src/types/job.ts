export type JobDomain =
  | 'software_engineering'
  | 'data_science'
  | 'product_management'
  | 'marketing'
  | 'sales'
  | 'finance'
  | 'hr'
  | 'operations'
  | 'design'
  | 'consulting'
  | 'healthcare'
  | 'legal'
  | 'education'
  | 'other'

export interface JobTarget {
  id: string
  userId: string
  // Job details
  title: string
  domain: JobDomain
  description: string
  requirements: string[]
  niceToHave: string[]
  // Company details
  companyName: string
  companyUrl?: string
  companyDescription?: string
  companyCulture?: string
  companySize?: string
  industry?: string
  // AI analysis results
  matchScore?: number             // 0-100, how well user profile matches
  strengthAreas: string[]         // user's strong points for this role
  gapAreas: string[]              // areas needing improvement
  keywordsToHighlight: string[]   // important terms from job description
  createdAt: Date
  updatedAt: Date
}

export interface CandidateAssessment {
  jobTargetId: string
  userId: string
  overallScore: number            // 0-100
  technicalFit: number
  culturalFit: number
  experienceFit: number
  strengthSummary: string
  gapSummary: string
  recommendedFocusAreas: string[]
  studyPlanSuggestions: string[]
  generatedAt: Date
}
