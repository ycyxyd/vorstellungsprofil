import type { ShowcaseSlide } from '@/components/ui/FeatureShowcase'

// Data-driven so marketing copy can change without touching the component.
export const SHOWCASE_SLIDES: ShowcaseSlide[] = [
  {
    id: 'analysis',
    eyebrow: 'Profile Analysis',
    title: 'Know exactly where you stand',
    description:
      'Your resume is matched against the real job description using semantic similarity plus requirement-by-requirement coverage — so the score is explainable, not a black box.',
    bullets: [
      'See which requirements you already cover',
      'See which ones you do not — before the recruiter does',
      'Import from LinkedIn, XING, or paste your CV',
    ],
    accent: 'bg-blue-400/20 text-blue-200',
  },
  {
    id: 'quiz',
    eyebrow: 'Question Bank',
    title: '900+ questions, scheduled to stick',
    description:
      'Practice questions tailored to your target role. Spaced repetition brings back the ones you struggled with right as you are about to forget them.',
    bullets: [
      'Questions generated for your specific role',
      'Ranked by importance: critical, high, medium',
      'AI scores your answer and shows a model answer',
    ],
    accent: 'bg-purple-400/20 text-purple-200',
  },
  {
    id: 'interview',
    eyebrow: 'Virtual Interview',
    title: 'Face the whole panel, not just one bot',
    description:
      'Practice with HR, your future manager, a domain expert, and the CEO — each with a distinct focus, across multiple rounds, in English, German, or Chinese.',
    bullets: [
      'Multi-round simulation with a configurable agenda',
      'STAR breakdown showing exactly which part you missed',
      'Real pacing and filler-word metrics, not AI guesswork',
    ],
    accent: 'bg-green-400/20 text-green-200',
  },
]
