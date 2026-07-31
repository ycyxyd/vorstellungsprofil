import { prisma } from '../db/prisma'
import { sendPushToUser } from './push'

// Notification copy is deliberately tied to moments where the user can act immediately — the
// behavioural-economics research on reminders (docs/02-COMPETITOR-ALGORITHM-RESEARCH.md §4) finds
// early/arbitrary reminders get forgotten, while ones aligned to an actionable moment convert.
// Kept as plain English strings for now; these need to move into the shared i18n dictionary when
// mobile i18n is wired up (see docs/01 §3 gap #4), otherwise German/Chinese users get English pushes.

export async function notifyJobAnalysisReady(userId: string, jobTitle: string, jobId: string) {
  return sendPushToUser(userId, {
    title: 'Your fit analysis is ready',
    body: `See how well you match "${jobTitle}" and what to improve.`,
    url: `/jobs/${jobId}`,
  })
}

export async function notifyInterviewFeedbackReady(userId: string, sessionId: string, score: number) {
  return sendPushToUser(userId, {
    title: 'Your interview feedback is ready',
    body: `You scored ${score}/100. Tap to see your detailed breakdown.`,
    url: `/interview/${sessionId}`,
  })
}

export async function notifyWeeklyInterviewReset(userId: string) {
  return sendPushToUser(userId, {
    title: 'Your free interview has reset',
    body: 'You have a fresh virtual interview available this week. Practice now?',
    url: '/interview',
  })
}

export async function notifyQuestionsDueForReview(userId: string, dueCount: number) {
  return sendPushToUser(userId, {
    title: `${dueCount} question${dueCount === 1 ? '' : 's'} due for review`,
    body: 'Reviewing right when you are about to forget is what makes practice stick.',
    url: '/quiz',
  })
}

// Intended to be invoked by a scheduler (cron/Cloud Scheduler/etc.) via POST /api/notifications/run-due-reviews.
// The deployment shape for that scheduler is still an open decision — see
// docs/03-ARCHITECTURE-MULTIPLATFORM-PLAN.md §5.
export async function sendDueReviewReminders(): Promise<{ usersNotified: number }> {
  const now = new Date()
  const dueByUser = await prisma.questionReviewState.groupBy({
    by: ['userId'],
    where: { nextReviewAt: { lte: now } },
    _count: { questionId: true },
  })

  let usersNotified = 0
  for (const row of dueByUser) {
    const count = row._count.questionId
    if (count === 0) continue
    const { sent } = await notifyQuestionsDueForReview(row.userId, count)
    if (sent > 0) usersNotified++
  }
  return { usersNotified }
}
