import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Card } from '../../../src/components/Card'
import { Input } from '../../../src/components/Input'
import { Button } from '../../../src/components/Button'
import { PageLoader } from '../../../src/components/LoadingSpinner'
import { interviewApi } from '../../../src/lib/api'
import { colors, radius, spacing } from '../../../src/lib/theme'

type Turn = { id: string; speaker: 'interviewer' | 'candidate'; text: string; interviewerRole?: string }
type Feedback = {
  overallScore: number
  strengths: Array<{ area: string; detail: string }>
  improvements: Array<{ area: string; detail: string }>
  missedOpportunities: string[]
  summaryText: string
  recommendation: string
  languageFeedback: { fluencyScore: number }
  contentFeedback: {
    relevanceScore: number; starMethodUsage: number; fillerWordCount: number
    starBreakdown: {
      situation: { present: boolean; specific: boolean }
      task: { present: boolean; clear: boolean }
      action: { present: boolean; ownContribution: boolean }
      result: { present: boolean; quantified: boolean }
    }
  }
}
type Session = {
  id: string; title: string; status: string; transcript: Turn[]
  interviewers: Array<{ role: string; name: string }>
  finalFeedback?: Feedback; overallScore?: number
  jobTarget: { title: string; companyName: string }
}

export default function InterviewSessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [session, setSession] = useState<Session | null>(null)
  const [userText, setUserText] = useState('')
  const [loading, setLoading] = useState(false)
  const [phase, setPhase] = useState<'chat' | 'results'>('chat')
  const scrollRef = useRef<ScrollView>(null)

  useEffect(() => {
    interviewApi.get(id).then(r => {
      const data = r.data as Session
      setSession(data)
      if (data.status === 'completed') setPhase('results')
    })
  }, [id])

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true })
  }, [session?.transcript.length])

  const fetchNext = async () => {
    setLoading(true)
    try {
      const res = await interviewApi.next(id)
      setSession(prev => prev ? { ...prev, transcript: [...prev.transcript, res.data.turn] } : prev)
    } catch { /* ignore */ } finally { setLoading(false) }
  }

  const sendResponse = async () => {
    if (!userText.trim()) return
    setLoading(true)
    const text = userText
    setUserText('')
    try {
      const res = await interviewApi.respond(id, text)
      setSession(prev => prev ? { ...prev, transcript: [...prev.transcript, res.data.turn] } : prev)
      await new Promise(r => setTimeout(r, 800))
      const next = await interviewApi.next(id)
      setSession(prev => prev ? { ...prev, transcript: [...prev.transcript, next.data.turn] } : prev)
    } catch { /* ignore */ } finally { setLoading(false) }
  }

  const completeInterview = async () => {
    setLoading(true)
    try {
      const res = await interviewApi.complete(id)
      setSession(res.data.session as Session)
      setPhase('results')
    } catch { /* ignore */ } finally { setLoading(false) }
  }

  if (!session) return <PageLoader />

  const scoreGrade = (s: number) => (s >= 85 ? 'A' : s >= 70 ? 'B' : s >= 55 ? 'C' : 'D')

  if (phase === 'results' && session.finalFeedback) {
    const fb = session.finalFeedback
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.resultsContent}>
        <View style={styles.gradeCircle}>
          <Text style={styles.gradeText}>{scoreGrade(fb.overallScore)}</Text>
        </View>
        <Text style={styles.scoreHeadline}>{fb.overallScore}/100</Text>
        <Text style={styles.recommendation}>{fb.recommendation.replace(/_/g, ' ')}</Text>
        {/* Practice feedback, not an employer's verdict — see the web results screen for the
            same disclaimer and the reasoning behind it. */}
        <Text style={styles.disclaimer}>
          This is AI practice feedback to help you prepare — not an assessment by a real employer,
          and not a prediction of any hiring outcome.
        </Text>

        <Card>
          <Text style={styles.cardTitle}>Overall Assessment</Text>
          <Text style={styles.bodyText}>{fb.summaryText}</Text>
        </Card>

        <Card>
          <Text style={[styles.cardTitle, { color: colors.success }]}>✓ Strengths</Text>
          {fb.strengths.map((s, i) => (
            <View key={i} style={styles.listItem}>
              <Text style={styles.listItemTitle}>{s.area}</Text>
              <Text style={styles.listItemDesc}>{s.detail}</Text>
            </View>
          ))}
        </Card>

        <Card>
          <Text style={[styles.cardTitle, { color: colors.warning }]}>↑ To Improve</Text>
          {fb.improvements.map((s, i) => (
            <View key={i} style={styles.listItem}>
              <Text style={styles.listItemTitle}>{s.area}</Text>
              <Text style={styles.listItemDesc}>{s.detail}</Text>
            </View>
          ))}
        </Card>

        {fb.missedOpportunities.length > 0 && (
          <Card style={{ backgroundColor: colors.warningBg, borderColor: colors.warningBorder }}>
            <Text style={styles.cardTitle}>Missed Opportunities</Text>
            {fb.missedOpportunities.map((m, i) => <Text key={i} style={styles.bodyText}>• {m}</Text>)}
          </Card>
        )}

        <View style={styles.miniScores}>
          <MiniScore label="Fluency" value={fb.languageFeedback.fluencyScore} />
          <MiniScore label="Relevance" value={fb.contentFeedback.relevanceScore} />
          <MiniScore label="STAR Method" value={fb.contentFeedback.starMethodUsage} />
        </View>

        <Card>
          <Text style={styles.cardTitle}>⭐ STAR Method Breakdown</Text>
          <View style={styles.starGrid}>
            <StarCheck label="Situation" checks={[fb.contentFeedback.starBreakdown.situation.present, fb.contentFeedback.starBreakdown.situation.specific]} />
            <StarCheck label="Task" checks={[fb.contentFeedback.starBreakdown.task.present, fb.contentFeedback.starBreakdown.task.clear]} />
            <StarCheck label="Action" checks={[fb.contentFeedback.starBreakdown.action.present, fb.contentFeedback.starBreakdown.action.ownContribution]} />
            <StarCheck label="Result" checks={[fb.contentFeedback.starBreakdown.result.present, fb.contentFeedback.starBreakdown.result.quantified]} />
          </View>
          {fb.contentFeedback.fillerWordCount > 0 && (
            <Text style={styles.fillerNote}>
              {fb.contentFeedback.fillerWordCount} filler word{fb.contentFeedback.fillerWordCount === 1 ? '' : 's'} detected (e.g. "um", "like").
            </Text>
          )}
        </Card>

        <View style={styles.rowGap}>
          <Button title="Practice Again" onPress={() => router.push('/interview')} />
          <Button title="Study Questions" variant="secondary" onPress={() => router.push('/quiz')} />
        </View>
      </ScrollView>
    )
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <View style={styles.chatHeader}>
        <Text style={styles.chatTitle}>{session.title}</Text>
        <Text style={styles.chatSub}>{session.jobTarget.title} @ {session.jobTarget.companyName}</Text>
      </View>

      <ScrollView ref={scrollRef} style={styles.transcript} contentContainerStyle={styles.transcriptContent}>
        {session.transcript.map(turn => (
          <View key={turn.id} style={[styles.turnRow, turn.speaker === 'candidate' && styles.turnRowEnd]}>
            <View style={[styles.bubble, turn.speaker === 'candidate' ? styles.bubbleCandidate : styles.bubbleInterviewer]}>
              {turn.speaker === 'interviewer' && turn.interviewerRole && (
                <Text style={styles.bubbleRole}>{turn.interviewerRole.replace(/_/g, ' ')}</Text>
              )}
              <Text style={turn.speaker === 'candidate' ? styles.bubbleTextCandidate : styles.bubbleTextInterviewer}>{turn.text}</Text>
            </View>
          </View>
        ))}
        {loading && <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.sm }} />}
      </ScrollView>

      {session.transcript.length === 0 ? (
        <View style={styles.footer}>
          <Button title="Start Interview" onPress={fetchNext} loading={loading} />
        </View>
      ) : session.status !== 'completed' ? (
        <View style={styles.footer}>
          <View style={styles.inputRow}>
            <Input value={userText} onChangeText={setUserText} placeholder="Type your answer..." multiline style={styles.chatInput} />
            <Button title="Send" onPress={sendResponse} disabled={!userText.trim() || loading} />
          </View>
          <Button title="Complete & Get Score" variant="secondary" onPress={completeInterview} loading={loading} />
        </View>
      ) : null}
    </KeyboardAvoidingView>
  )
}

function StarCheck({ label, checks }: { label: string; checks: [boolean, boolean] }) {
  return (
    <View style={styles.starItem}>
      <Text style={styles.starItemLabel}>{label}</Text>
      <View style={styles.starDots}>
        {checks.map((present, i) => (
          <View key={i} style={[styles.starDot, present && styles.starDotActive]}>
            <Text style={[styles.starDotText, present && styles.starDotTextActive]}>{present ? '✓' : '·'}</Text>
          </View>
        ))}
      </View>
    </View>
  )
}

function MiniScore({ label, value }: { label: string; value: number }) {
  return (
    <Card style={styles.miniScoreCard}>
      <Text style={styles.miniScoreValue}>{value}</Text>
      <Text style={styles.miniScoreLabel}>{label}</Text>
    </Card>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  chatHeader: { padding: spacing.lg, backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border },
  chatTitle: { fontWeight: '700', color: colors.text, fontSize: 15 },
  chatSub: { color: colors.textFaint, fontSize: 12, marginTop: 2 },
  transcript: { flex: 1 },
  transcriptContent: { padding: spacing.lg, gap: spacing.sm },
  turnRow: { flexDirection: 'row', justifyContent: 'flex-start' },
  turnRowEnd: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '85%', borderRadius: radius.lg, padding: spacing.md },
  bubbleInterviewer: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  bubbleCandidate: { backgroundColor: colors.primary },
  bubbleRole: { fontSize: 10, fontWeight: '700', color: colors.textFaint, marginBottom: 4, textTransform: 'capitalize' },
  bubbleTextInterviewer: { color: colors.text, fontSize: 13, lineHeight: 19 },
  bubbleTextCandidate: { color: '#fff', fontSize: 13, lineHeight: 19 },
  footer: { padding: spacing.md, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border, gap: spacing.sm },
  inputRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' },
  chatInput: { flex: 1, marginBottom: 0 },
  resultsContent: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md, alignItems: 'stretch' },
  gradeCircle: {
    width: 96, height: 96, borderRadius: 48, backgroundColor: colors.successBg,
    alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginTop: spacing.lg,
  },
  gradeText: { fontSize: 36, fontWeight: '800', color: colors.success },
  scoreHeadline: { fontSize: 28, fontWeight: '800', color: colors.text, textAlign: 'center', marginTop: spacing.sm },
  recommendation: { textAlign: 'center', color: colors.textMuted, textTransform: 'capitalize', marginBottom: spacing.sm },
  disclaimer: { textAlign: 'center', color: colors.textFaint, fontSize: 11, lineHeight: 16, marginBottom: spacing.md, paddingHorizontal: spacing.md },
  cardTitle: { fontWeight: '700', fontSize: 15, color: colors.text, marginBottom: spacing.sm },
  bodyText: { fontSize: 13, color: colors.text, lineHeight: 20 },
  listItem: { marginBottom: spacing.sm },
  listItemTitle: { fontWeight: '600', fontSize: 13, color: colors.text },
  listItemDesc: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  miniScores: { flexDirection: 'row', gap: spacing.sm },
  miniScoreCard: { flex: 1, alignItems: 'center' },
  miniScoreValue: { fontSize: 20, fontWeight: '800', color: colors.text },
  miniScoreLabel: { fontSize: 11, color: colors.textFaint, marginTop: 2 },
  starGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  starItem: { width: '47%', backgroundColor: '#f8fafc', borderRadius: radius.md, padding: spacing.sm },
  starItemLabel: { fontWeight: '600', fontSize: 12, color: colors.text, marginBottom: spacing.xs },
  starDots: { flexDirection: 'row', gap: spacing.xs },
  starDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#e2e8f0', alignItems: 'center', justifyContent: 'center' },
  starDotActive: { backgroundColor: colors.successBg },
  starDotText: { fontSize: 10, color: colors.textFaint },
  starDotTextActive: { color: colors.success, fontWeight: '700' },
  fillerNote: { fontSize: 11, color: colors.textFaint, marginTop: spacing.sm },
  rowGap: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center', marginTop: spacing.md },
})
