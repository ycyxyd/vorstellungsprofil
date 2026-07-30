import React, { useCallback, useState } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Link, router, useFocusEffect } from 'expo-router'
import { Card } from '../../../src/components/Card'
import { Input } from '../../../src/components/Input'
import { Button } from '../../../src/components/Button'
import { ChipGroup } from '../../../src/components/ChipGroup'
import { interviewApi, jobsApi } from '../../../src/lib/api'
import { useAuthStore } from '../../../src/lib/store'
import { colors, radius, spacing } from '../../../src/lib/theme'
import type { Language } from '@interviewace/shared'

type InterviewSummary = {
  id: string; title: string; status: string; overallScore?: number
  createdAt: string; jobTarget: { title: string; companyName: string }
}
type JobOption = { id: string; title: string; companyName: string }

const INTERVIEWER_PRESETS = [
  { role: 'hr', name: 'Sarah', label: 'HR Recruiter', icon: '👩‍💼' },
  { role: 'hiring_manager', name: 'Michael', label: 'Hiring Manager', icon: '👔' },
  { role: 'technical_lead', name: 'Alex', label: 'Technical Lead', icon: '💻' },
  { role: 'domain_expert', name: 'Dr. Chen', label: 'Domain Expert', icon: '🎓' },
  { role: 'ceo_founder', name: 'James', label: 'CEO / Founder', icon: '🏆' },
]
const ROUND_PRESETS = [
  { value: 'hr_screen', label: 'HR Screen' },
  { value: 'technical', label: 'Technical' },
  { value: 'behavioral', label: 'Behavioral' },
  { value: 'final', label: 'Final' },
]
const DURATIONS = [15, 30, 45, 60, 90, 120]
const AGENDA_PRESETS = [
  { value: 'self_intro', label: 'Self Intro', icon: '👋' },
  { value: 'career_review', label: 'Career Review', icon: '📋' },
  { value: 'behavioral', label: 'Behavioral (STAR)', icon: '⭐' },
  { value: 'technical', label: 'Technical', icon: '💻' },
  { value: 'case_study', label: 'Case Study', icon: '📊' },
  { value: 'situational', label: 'Situational', icon: '🎯' },
  { value: 'stress', label: 'Stress', icon: '🔥' },
  { value: 'qa', label: 'Your Q&A', icon: '❓' },
  { value: 'salary', label: 'Salary', icon: '💰' },
]
const DEFAULT_AGENDA = ['self_intro', 'behavioral', 'qa']
const LANGUAGES: Array<{ value: Language; label: string }> = [
  { value: 'en', label: 'English' },
  { value: 'de', label: 'Deutsch' },
  { value: 'zh', label: '中文' },
]

export default function InterviewListScreen() {
  const user = useAuthStore(s => s.user)
  const isPro = user?.subscriptionTier !== 'free'
  const [sessions, setSessions] = useState<InterviewSummary[]>([])
  const [jobs, setJobs] = useState<JobOption[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [creating, setCreating] = useState(false)

  const [jobTargetId, setJobTargetId] = useState('')
  const [title, setTitle] = useState('My Interview')
  const [round, setRound] = useState('behavioral')
  const [language, setLanguage] = useState(user?.language || 'en')
  const [duration, setDuration] = useState(45)
  const [interviewers, setInterviewers] = useState<string[]>(['hr', 'hiring_manager'])
  const [agenda, setAgenda] = useState<string[]>(DEFAULT_AGENDA)

  useFocusEffect(useCallback(() => {
    interviewApi.list().then(r => setSessions(r.data as InterviewSummary[])).catch(() => {})
    jobsApi.list().then(r => setJobs(r.data as JobOption[])).catch(() => {})
  }, []))

  const toggleInterviewer = (role: string) => {
    setInterviewers(prev => prev.includes(role) ? prev.filter(r => r !== role) : [...prev, role])
  }
  const toggleAgenda = (value: string) => {
    setAgenda(prev => prev.includes(value) ? prev.filter(a => a !== value) : [...prev, value])
  }

  const handleCreate = async () => {
    if (!jobTargetId) { Alert.alert('Please choose a job target first'); return }
    if (interviewers.length === 0) { Alert.alert('Please select at least one interviewer'); return }
    if (agenda.length === 0) { Alert.alert('Please select at least one agenda item'); return }
    setCreating(true)
    try {
      const res = await interviewApi.create({
        jobTargetId,
        title,
        rounds: [round],
        language,
        durationMinutesPerRound: duration,
        agenda,
        interviewers: interviewers.map(role => {
          const preset = INTERVIEWER_PRESETS.find(p => p.role === role)!
          return { role, name: preset.name, personality: 'professional', focusAreas: [], language }
        }),
      })
      router.push(`/interview/${(res.data as { id: string }).id}`)
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } }
      if (err.response?.data?.message) Alert.alert(err.response.data.message)
    } finally { setCreating(false) }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>Virtual Interviews</Text>
        <Button title={showCreate ? 'Cancel' : '+ New'} variant={showCreate ? 'secondary' : 'primary'} onPress={() => setShowCreate(v => !v)} />
      </View>
      {!isPro && <Text style={styles.freeNotice}>Free: 1 interview/week</Text>}

      {showCreate && (
        <Card style={styles.wizard}>
          <Text style={styles.sectionTitle}>Job Target *</Text>
          {jobs.length === 0 ? (
            <Text style={styles.warn}>No job targets yet — add one first from the Jobs tab.</Text>
          ) : (
            <View style={styles.chipWrap}>
              <ChipGroup
                options={jobs.map(j => ({ value: j.id, label: j.title }))}
                value={jobTargetId}
                onChange={v => {
                  setJobTargetId(v)
                  const job = jobs.find(j => j.id === v)
                  if (job) setTitle(`${job.title} @ ${job.companyName}`)
                }}
              />
            </View>
          )}

          <Input label="Interview Title" value={title} onChangeText={setTitle} placeholder="e.g. Google SWE Final Round" />

          <Text style={styles.sectionTitle}>Language</Text>
          <View style={styles.chipWrap}><ChipGroup options={LANGUAGES} value={language} onChange={setLanguage} /></View>

          <Text style={styles.sectionTitle}>Round Type</Text>
          <View style={styles.chipWrap}><ChipGroup options={ROUND_PRESETS} value={round} onChange={setRound} /></View>

          <Text style={styles.sectionTitle}>Duration</Text>
          <View style={styles.chipWrap}>
            <ChipGroup options={DURATIONS.map(d => ({ value: String(d), label: `${d} min` }))} value={String(duration)} onChange={v => setDuration(Number(v))} />
          </View>

          <Text style={styles.sectionTitle}>Interviewers ({interviewers.length} selected)</Text>
          {INTERVIEWER_PRESETS.map(p => {
            const active = interviewers.includes(p.role)
            return (
              <Pressable key={p.role} onPress={() => toggleInterviewer(p.role)} style={[styles.presetRow, active && styles.presetRowActive]}>
                <Text style={styles.presetIcon}>{p.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.presetName}>{p.name}</Text>
                  <Text style={styles.presetLabel}>{p.label}</Text>
                </View>
                <Text style={styles.checkMark}>{active ? '✓' : ''}</Text>
              </Pressable>
            )
          })}

          <Text style={styles.sectionTitle}>Agenda ({agenda.length} selected)</Text>
          <View style={styles.chipWrap}>
            {AGENDA_PRESETS.map(item => {
              const active = agenda.includes(item.value)
              return (
                <Pressable key={item.value} onPress={() => toggleAgenda(item.value)} style={[styles.agendaChip, active && styles.agendaChipActive]}>
                  <Text style={[styles.agendaChipText, active && styles.agendaChipTextActive]}>{item.icon} {item.label}</Text>
                </Pressable>
              )
            })}
          </View>

          <Button title={creating ? 'Preparing…' : '🎙 Start Interview'} onPress={handleCreate} loading={creating} />
        </Card>
      )}

      {sessions.length === 0 ? (
        <Card style={styles.empty}>
          <Text style={styles.emptyTitle}>No interviews yet</Text>
          <Text style={styles.emptyDesc}>Start your first virtual interview above</Text>
        </Card>
      ) : (
        sessions.map(s => (
          <Link key={s.id} href={`/interview/${s.id}`} asChild>
            <Pressable style={styles.sessionCard}>
              <View style={[styles.scoreBadge, s.overallScore == null ? styles.scoreNeutral : s.overallScore >= 80 ? styles.scoreGood : s.overallScore >= 60 ? styles.scoreOk : styles.scoreBad]}>
                <Text style={styles.scoreText}>{s.overallScore ?? '—'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.sessionTitle}>{s.title}</Text>
                <Text style={styles.sessionSub}>{s.jobTarget.title} @ {s.jobTarget.companyName}</Text>
              </View>
              <Text style={styles.sessionStatus}>{s.status}</Text>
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
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  freeNotice: { color: colors.warning, fontSize: 12, marginTop: -spacing.sm },
  wizard: { gap: spacing.xs, borderWidth: 2, borderColor: colors.primaryLight },
  sectionTitle: { fontWeight: '700', fontSize: 13, color: colors.text, marginTop: spacing.sm, marginBottom: spacing.xs },
  warn: { color: colors.warning, fontSize: 12 },
  chipWrap: { marginBottom: spacing.xs },
  presetRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.xs },
  presetRowActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  presetIcon: { fontSize: 20 },
  presetName: { fontWeight: '700', fontSize: 13, color: colors.text },
  presetLabel: { fontSize: 11, color: colors.textMuted },
  checkMark: { color: colors.primary, fontWeight: '800' },
  agendaChip: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, marginRight: spacing.xs, marginBottom: spacing.xs },
  agendaChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  agendaChipText: { fontSize: 11, color: colors.text },
  agendaChipTextActive: { color: colors.primary, fontWeight: '700' },
  empty: { alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.xs },
  emptyTitle: { fontWeight: '700', color: colors.text },
  emptyDesc: { color: colors.textMuted, fontSize: 12 },
  sessionCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  scoreBadge: { width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  scoreNeutral: { backgroundColor: '#f1f5f9' },
  scoreGood: { backgroundColor: colors.successBg },
  scoreOk: { backgroundColor: colors.warningBg },
  scoreBad: { backgroundColor: colors.dangerBg },
  scoreText: { fontWeight: '800', fontSize: 15, color: colors.text },
  sessionTitle: { fontWeight: '700', color: colors.text, fontSize: 14 },
  sessionSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  sessionStatus: { color: colors.textFaint, fontSize: 11, textTransform: 'capitalize' },
})
