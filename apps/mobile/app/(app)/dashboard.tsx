import React, { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Link } from 'expo-router'
import { Card } from '../../src/components/Card'
import { jobsApi, interviewApi } from '../../src/lib/api'
import { useAuthStore } from '../../src/lib/store'
import { colors, radius, spacing } from '../../src/lib/theme'

type InterviewSummary = { status: string; overallScore?: number }

export default function DashboardScreen() {
  const user = useAuthStore(s => s.user)
  const isPro = user?.subscriptionTier !== 'free'
  const [stats, setStats] = useState({ jobs: 0, interviews: 0, avgScore: 0 })

  useEffect(() => {
    Promise.all([jobsApi.list(), interviewApi.list()])
      .then(([jobsRes, interviewsRes]) => {
        const interviews = interviewsRes.data as InterviewSummary[]
        const completed = interviews.filter(i => i.status === 'completed')
        const avgScore = completed.length
          ? Math.round(completed.reduce((sum, i) => sum + (i.overallScore || 0), 0) / completed.length)
          : 0
        setStats({ jobs: (jobsRes.data as unknown[]).length, interviews: interviews.length, avgScore })
      })
      .catch(() => {})
  }, [])

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.welcome}>Welcome back, {user?.name?.split(' ')[0]} 👋</Text>
      <Text style={styles.ready}>Ready to ace your next interview?</Text>

      <View style={styles.statsRow}>
        <StatCard label="Job Targets" value={stats.jobs} />
        <StatCard label="Interviews Done" value={stats.interviews} />
        <StatCard label="Avg. Score" value={`${stats.avgScore}%`} />
      </View>

      {!isPro && (
        <Card style={styles.freeCard}>
          <Text style={styles.freeTitle}>Free Account Limits</Text>
          <Text style={styles.freeDesc}>1 virtual interview/week · 100 quiz questions</Text>
          <Link href="/profile" style={styles.upgradeLink}>Upgrade to Pro →</Link>
        </Card>
      )}

      <Link href="/jobs/new" asChild>
        <ActionCard title="Add Job Target" desc="Paste job description, link company website" emoji="➕" />
      </Link>
      <Link href="/quiz" asChild>
        <ActionCard title="Quiz Practice" desc={isPro ? 'All 900+ questions' : '100 questions (free)'} emoji="📚" />
      </Link>
      <Link href="/interview" asChild>
        <ActionCard title="Virtual Interview" desc={isPro ? 'Unlimited sessions' : '1 per week (free)'} emoji="🎥" />
      </Link>
    </ScrollView>
  )
}

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <Card style={styles.statCard}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </Card>
  )
}

function ActionCard({ title, desc, emoji, onPress }: { title: string; desc: string; emoji: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.actionCard}>
      <Text style={styles.actionEmoji}>{emoji}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.actionTitle}>{title}</Text>
        <Text style={styles.actionDesc}>{desc}</Text>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  welcome: { fontSize: 20, fontWeight: '800', color: colors.text },
  ready: { color: colors.textMuted, marginTop: spacing.xs, marginBottom: spacing.lg },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  statCard: { flex: 1, alignItems: 'center', paddingVertical: spacing.md },
  statValue: { fontSize: 20, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 11, color: colors.textMuted, marginTop: 2, textAlign: 'center' },
  freeCard: { backgroundColor: colors.warningBg, borderColor: colors.warningBorder, marginBottom: spacing.lg },
  freeTitle: { fontWeight: '700', color: colors.warning },
  freeDesc: { fontSize: 12, color: colors.warning, marginTop: 2, marginBottom: spacing.sm },
  upgradeLink: { color: colors.warning, fontWeight: '700', fontSize: 13 },
  actionCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md,
    backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.lg,
    borderWidth: 1, borderColor: colors.border,
  },
  actionEmoji: { fontSize: 28 },
  actionTitle: { fontWeight: '700', color: colors.text, fontSize: 14 },
  actionDesc: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
})
