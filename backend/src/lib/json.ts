export const j = {
  parse: <T = unknown>(v: string | null | undefined, fallback: T): T => {
    if (!v) return fallback
    try { return JSON.parse(v) as T } catch { return fallback }
  },
  str: (v: unknown): string => {
    try { return JSON.stringify(v ?? []) } catch { return '[]' }
  },
}

export function parseJobTarget(job: Record<string, unknown>) {
  return {
    ...job,
    requirements: j.parse(job.requirements as string, []),
    niceToHave: j.parse(job.niceToHave as string, []),
    strengthAreas: j.parse(job.strengthAreas as string, []),
    gapAreas: j.parse(job.gapAreas as string, []),
    keywordsToHighlight: j.parse(job.keywordsToHighlight as string, []),
  }
}

export function parseUserProfile(profile: Record<string, unknown>) {
  return {
    ...profile,
    parsedSkills: j.parse(profile.parsedSkills as string, []),
    parsedExperience: j.parse(profile.parsedExperience as string, []),
    parsedEducation: j.parse(profile.parsedEducation as string, []),
    parsedLanguages: j.parse(profile.parsedLanguages as string, []),
  }
}

export function parseInterviewSession(session: Record<string, unknown>) {
  return {
    ...session,
    rounds: j.parse(session.rounds as string, []),
    interviewers: j.parse(session.interviewers as string, []),
    transcript: j.parse(session.transcript as string, []),
    agenda: j.parse(session.agenda as string, []),
    finalFeedback: session.finalFeedback ? j.parse(session.finalFeedback as string, null) : null,
    roundScores: session.roundScores ? j.parse(session.roundScores as string, null) : null,
  }
}

export function parseQuestion(q: Record<string, unknown>) {
  return {
    ...q,
    tips: j.parse(q.tips as string, []),
    keywords: j.parse(q.keywords as string, []),
    questionTranslations: j.parse(q.questionTranslations as string, {}),
    sampleAnswerTranslations: j.parse(q.sampleAnswerTranslations as string, {}),
  }
}
