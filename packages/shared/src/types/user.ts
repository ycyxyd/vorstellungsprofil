export type Language = 'en' | 'de' | 'zh'

export type SubscriptionTier = 'free' | 'pro' | 'enterprise'

export interface User {
  id: string
  email: string
  name: string
  language: Language
  subscriptionTier: SubscriptionTier
  subscriptionExpiresAt?: Date
  createdAt: Date
  updatedAt: Date
}

export interface UserProfile {
  id: string
  userId: string
  // Resume data
  resumeText?: string
  resumeFileUrl?: string
  // Social links
  linkedinUrl?: string
  xingUrl?: string
  facebookUrl?: string
  personalWebsiteUrl?: string
  // Parsed profile data
  parsedSkills: string[]
  parsedExperience: ExperienceEntry[]
  parsedEducation: EducationEntry[]
  parsedLanguages: string[]
  createdAt: Date
  updatedAt: Date
}

export interface ExperienceEntry {
  title: string
  company: string
  startDate: string
  endDate?: string
  description: string
  skills: string[]
}

export interface EducationEntry {
  degree: string
  institution: string
  field: string
  graduationYear: string
}
