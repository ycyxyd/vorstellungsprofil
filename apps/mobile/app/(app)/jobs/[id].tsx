import React, { useEffect, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Link, router, useLocalSearchParams } from 'expo-router'
import { Card } from '../../../src/components/Card'
import { Button } from '../../../src/components/Button'
import { PageLoader } from '../../../src/components/LoadingSpinner'
import { jobsApi } from '../../../src/lib/api'
import { colors, radius, spacing } from '../../../src/lib/theme'

type Assessment = {
  overallScore: number; technicalFit: number; culturalFit: number; experienceFit: number
  strengthSummary: string; gapSummary: string; studyPlanSuggestions: string[]
}
type Job = {
  id: string; title: string; companyName: string; domain: string
  matchScore?: number; strengthAreas: string[]; gapAreas: string[]
  assessment?: Assessment | null
}

export default function JobDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [job, setJob] = useState<Job | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [genLoading, setGenLoading] = useState(false)

  const load = () => jobsApi.get(id).then(r => setJob(r.data as Job)).catch(() => router.back())

  useEffect(() => { load().finally(() => setLoading(false)) }, [id])

  const onRefresh = async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }

  const generateQuestions = async () => {
    setGenLoading(true)
    try { await jobsApi.generateQuestions(id, 30) } finally { setGenLoading(false) }
  }

  if (loading) return <PageLoader />
  if (!job) return null

  const a = job.assessment
  const scoreBar = (v: number) => (
    <View style={styles.barRow}>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${v}%`, backgroundColor: v >= 70 ? colors.success : v >= 50 ? colors.warning : colors.danger }]} />
      </View>
      <Text style={styles.barValue}>{v}%</Text>
    </View>
  )

  return (
    <ScrollView
      style={styles.container} contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.header}>
        <Text style={styles.title}>{job.title}</Text>
        <Text style={styles.sub}>{job.companyName}</Text>
        {job.matchScore != null && <Text style={styles.fitBadge}>{job.matchScore}% fit</Text>}
      </View>

      <View style={styles.quickActions}>
        <Link href={`/quiz?jobId=${id}`} asChild>
          <Card style={styles.quickCard}>
            <Text style={styles.quickTitle}>📚 Practice Quiz</Text>
            <Text style={styles.quickDesc}>Job-specific questions</Text>
          </Card>
        </Link>
        <Link href="/interview" asChild>
          <Card style={styles.quickCard}>
            <Text style={styles.quickTitle}>🎥 Mock Interview</Text>
            <Text style={styles.quickDesc}>AI panel interview</Text>
          </Card>
        </Link>
      </View>

      {a ? (
        <>
          <Card>
            <Text style={styles.cardTitle}>Fit Analysis</Text>
            <Text style={styles.fitLabel}>Technical Fit</Text>{scoreBar(a.technicalFit)}
            <Text style={styles.fitLabel}>Cultural Fit</Text>{scoreBar(a.culturalFit)}
            <Text style={styles.fitLabel}>Experience Fit</Text>{scoreBar(a.experienceFit)}
          </Card>

          <Card>
            <Text style={[styles.cardTitle, { color: colors.success }]}>✓ Strengths</Text>
            <Text style={styles.summaryText}>{a.strengthSummary}</Text>
            {job.strengthAreas?.map(s => <Text key={s} style={styles.strengthItem}>✓ {s}</Text>)}
          </Card>

          <Card>
            <Text style={[styles.cardTitle, { color: colors.warning }]}>↑ Gaps to Address</Text>
            <Text style={styles.summaryText}>{a.gapSummary}</Text>
            {job.gapAreas?.map(g => <Text key={g} style={styles.gapItem}>↑ {g}</Text>)}
          </Card>

          {a.studyPlanSuggestions?.length > 0 && (
            <Card>
              <Text style={styles.cardTitle}>Study Plan Suggestions</Text>
              {a.studyPlanSuggestions.map((s, i) => (
                <Text key={i} style={styles.studyItem}>{i + 1}. {s}</Text>
              ))}
            </Card>
          )}
        </>
      ) : (
        <Card style={styles.pendingCard}>
          <Text style={styles.pendingTitle}>AI Analysis Running</Text>
          <Text style={styles.pendingDesc}>Usually takes 30–60 seconds. Pull down to refresh.</Text>
        </Card>
      )}

      <Card>
        <Text style={styles.cardTitle}>Interview Questions</Text>
        <Text style={styles.pendingDesc}>AI-generated questions specific to this role</Text>
        <View style={styles.actionsRow}>
          <Button title={genLoading ? 'Generating…' : 'Generate 30 more'} variant="secondary" onPress={generateQuestions} loading={genLoading} />
          <Link href={`/quiz?jobId=${id}`} asChild><Button title="Practice →" onPress={() => {}} /></Link>
        </View>
      </Card>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  header: { marginBottom: spacing.xs },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  sub: { color: colors.textMuted, marginTop: 2 },
  fitBadge: { marginTop: spacing.sm, alignSelf: 'flex-start', backgroundColor: colors.successBg, color: colors.success, fontWeight: '800', paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.md, overflow: 'hidden' },
  quickActions: { flexDirection: 'row', gap: spacing.sm },
  quickCard: { flex: 1 },
  quickTitle: { fontWeight: '700', fontSize: 13, color: colors.text },
  quickDesc: { fontSize: 11, color: colors.textFaint, marginTop: 2 },
  cardTitle: { fontWeight: '700', fontSize: 15, color: colors.text, marginBottom: spacing.sm },
  fitLabel: { fontSize: 11, color: colors.textMuted, marginBottom: 4 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: '#f1f5f9', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  barValue: { fontSize: 12, fontWeight: '700', color: colors.text, width: 36, textAlign: 'right' },
  summaryText: { fontSize: 13, color: colors.text, marginBottom: spacing.sm, lineHeight: 19 },
  strengthItem: { fontSize: 12, color: colors.success, marginBottom: 2 },
  gapItem: { fontSize: 12, color: colors.warning, marginBottom: 2 },
  studyItem: { fontSize: 13, color: colors.text, marginBottom: spacing.xs, lineHeight: 19 },
  pendingCard: { alignItems: 'center', paddingVertical: spacing.xl },
  pendingTitle: { fontWeight: '700', color: colors.text },
  pendingDesc: { fontSize: 12, color: colors.textFaint, marginTop: 4, textAlign: 'center' },
  actionsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
})
