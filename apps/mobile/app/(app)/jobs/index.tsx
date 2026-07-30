import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Link, useFocusEffect } from 'expo-router'
import { Card } from '../../../src/components/Card'
import { Button } from '../../../src/components/Button'
import { PageLoader } from '../../../src/components/LoadingSpinner'
import { jobsApi } from '../../../src/lib/api'
import { colors, radius, spacing } from '../../../src/lib/theme'

type Job = {
  id: string
  title: string
  companyName: string
  domain: string
  matchScore?: number
  strengthAreas: string[]
  gapAreas: string[]
  assessment?: { overallScore: number } | null
}

export default function JobsListScreen() {
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(() => {
    jobsApi.list().then(r => setJobs(r.data as Job[])).catch(() => {}).finally(() => setLoading(false))
  }, [])

  useFocusEffect(useCallback(() => { load() }, [load]))

  const deleteJob = (id: string) => {
    Alert.alert('Delete this job target?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          setBusyId(id)
          try {
            await jobsApi.delete(id)
            setJobs(js => js.filter(j => j.id !== id))
          } finally { setBusyId(null) }
        },
      },
    ])
  }

  const scoreStyle = (s?: number) =>
    s == null ? styles.scoreNeutral : s >= 75 ? styles.scoreGood : s >= 50 ? styles.scoreOk : styles.scoreBad

  if (loading) return <PageLoader />

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>Job Targets</Text>
        <Link href="/jobs/new" asChild>
          <Button title="+ Add" onPress={() => {}} />
        </Link>
      </View>

      {jobs.length === 0 ? (
        <Card style={styles.empty}>
          <Text style={styles.emptyTitle}>No job targets yet</Text>
          <Text style={styles.emptyDesc}>Add the role you're applying for to get personalized interview prep</Text>
          <Link href="/jobs/new" asChild><Button title="Add your first job target →" onPress={() => {}} /></Link>
        </Card>
      ) : (
        jobs.map(job => (
          <Link key={job.id} href={`/jobs/${job.id}`} asChild>
            <Pressable style={styles.jobCard}>
              <View style={[styles.scoreBadge, scoreStyle(job.matchScore)]}>
                <Text style={styles.scoreBadgeText}>{job.matchScore != null ? `${job.matchScore}%` : '—'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.jobTitle}>{job.title}</Text>
                <Text style={styles.jobSub}>{job.companyName} · {job.domain.replace(/_/g, ' ')}</Text>
                {!job.assessment && job.matchScore == null && (
                  <Text style={styles.pending}>AI analysis pending…</Text>
                )}
              </View>
              <Pressable onPress={() => deleteJob(job.id)} disabled={busyId === job.id} hitSlop={8}>
                <Text style={styles.deleteText}>{busyId === job.id ? '…' : '✕'}</Text>
              </Pressable>
            </Pressable>
          </Link>
        ))
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  emptyTitle: { fontWeight: '700', color: colors.text },
  emptyDesc: { color: colors.textMuted, fontSize: 13, textAlign: 'center', marginBottom: spacing.sm },
  jobCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  scoreBadge: { width: 52, height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  scoreBadgeText: { fontWeight: '800', fontSize: 13 },
  scoreNeutral: { backgroundColor: '#f1f5f9' },
  scoreGood: { backgroundColor: colors.successBg },
  scoreOk: { backgroundColor: colors.warningBg },
  scoreBad: { backgroundColor: colors.dangerBg },
  jobTitle: { fontWeight: '700', color: colors.text, fontSize: 14 },
  jobSub: { color: colors.textMuted, fontSize: 12, marginTop: 2, textTransform: 'capitalize' },
  pending: { color: colors.textFaint, fontSize: 11, fontStyle: 'italic', marginTop: 4 },
  deleteText: { color: colors.textFaint, fontSize: 16, paddingHorizontal: spacing.xs },
})
