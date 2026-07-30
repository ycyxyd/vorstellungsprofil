import React, { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { Card } from '../../src/components/Card'
import { Input } from '../../src/components/Input'
import { Button } from '../../src/components/Button'
import { ChipGroup } from '../../src/components/ChipGroup'
import { quizApi, jobsApi } from '../../src/lib/api'
import { useAuthStore } from '../../src/lib/store'
import { colors, radius, spacing } from '../../src/lib/theme'

type Question = {
  id: string; question: string; category: string; priority: string; difficulty: string
  sequenceNumber?: number; sampleAnswer?: string; tips?: string[]
}
type JobOption = { id: string; title: string; companyName: string }
type Mode = 'browse' | 'quiz'

const PRIORITY_COLOR: Record<string, string> = {
  critical: colors.dangerBg, high: colors.warningBg, medium: '#fef9c3', low: '#f1f5f9',
}

export default function QuizScreen() {
  const { jobId: preselectedJobId } = useLocalSearchParams<{ jobId?: string }>()
  const user = useAuthStore(s => s.user)
  const isPro = user?.subscriptionTier !== 'free'

  const [questions, setQuestions] = useState<Question[]>([])
  const [total, setTotal] = useState(0)
  const [jobs, setJobs] = useState<JobOption[]>([])
  const [selectedJob, setSelectedJob] = useState(preselectedJobId || '')
  const [mode, setMode] = useState<Mode>('browse')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [expandedData, setExpandedData] = useState<Record<string, Question>>({})

  const [session, setSession] = useState<{ id: string; questionIds: string[] } | null>(null)
  const [quizIndex, setQuizIndex] = useState(0)
  const [showAnswer, setShowAnswer] = useState(false)
  const [answers, setAnswers] = useState<Record<string, { score?: number; feedback?: string }>>({})
  const [userInput, setUserInput] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    jobsApi.list().then(r => setJobs(r.data as JobOption[])).catch(() => {})
    loadQuestions()
  }, [selectedJob])

  const loadQuestions = async () => {
    try {
      const params: Record<string, string> = { limit: '50' }
      if (selectedJob) params.jobTargetId = selectedJob
      const res = await quizApi.getQuestions(params)
      setQuestions(res.data.questions)
      setTotal(res.data.total)
    } catch { /* ignore */ }
  }

  const startQuiz = async () => {
    setLoading(true)
    try {
      const res = await quizApi.startSession({ jobTargetId: selectedJob || undefined, mode: 'random', count: isPro ? 20 : 10 })
      setSession(res.data)
      setMode('quiz')
      setQuizIndex(0)
      setAnswers({})
      setShowAnswer(false)
      setUserInput('')
    } catch { /* ignore */ } finally { setLoading(false) }
  }

  const currentQ = session ? questions.find(q => q.id === session.questionIds[quizIndex]) : null

  const submitAnswer = async () => {
    if (!currentQ || !session || !userInput.trim()) return
    setLoading(true)
    try {
      const res = await quizApi.submitAnswer(session.id, { questionId: currentQ.id, userAnswer: userInput, timeSpentSeconds: 60 })
      setAnswers(prev => ({ ...prev, [currentQ.id]: { score: res.data.answer.aiScore, feedback: res.data.answer.aiFeedback } }))
      setShowAnswer(true)
    } catch { /* ignore */ } finally { setLoading(false) }
  }

  const toggleExpand = async (q: Question) => {
    if (expandedId === q.id) { setExpandedId(null); return }
    setExpandedId(q.id)
    if (!expandedData[q.id]) {
      try {
        const res = await quizApi.getQuestion(q.id)
        setExpandedData(prev => ({ ...prev, [q.id]: res.data }))
      } catch { /* ignore */ }
    }
  }

  if (mode === 'quiz' && session && currentQ) {
    const answer = answers[currentQ.id]
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.quizHeader}>
          <Text style={styles.progress}>{quizIndex + 1} / {session.questionIds.length}</Text>
          <Button title="Exit Quiz" variant="secondary" onPress={() => setMode('browse')} />
        </View>

        <Card>
          <View style={[styles.priorityBadge, { backgroundColor: PRIORITY_COLOR[currentQ.priority] || PRIORITY_COLOR.medium }]}>
            <Text style={styles.priorityText}>{currentQ.priority} · {currentQ.category}</Text>
          </View>
          <Text style={styles.questionText}>{currentQ.question}</Text>
        </Card>

        {!answer ? (
          <Card>
            <Input value={userInput} onChangeText={setUserInput} placeholder="Type your answer here..." multiline numberOfLines={5} style={styles.answerInput} />
            <View style={styles.rowGap}>
              <Button title={loading ? 'Evaluating...' : 'Submit & Evaluate'} onPress={submitAnswer} loading={loading} disabled={!userInput.trim()} />
              <Button title={showAnswer ? 'Hide Sample' : 'Show Sample'} variant="secondary" onPress={() => setShowAnswer(v => !v)} />
            </View>
            {showAnswer && (
              <View style={styles.sampleBox}>
                <Text style={styles.sampleLabel}>Sample Answer:</Text>
                <Text style={styles.sampleText}>{currentQ.sampleAnswer}</Text>
              </View>
            )}
          </Card>
        ) : (
          <Card>
            <Text style={styles.scoreText}>{answer.score && answer.score >= 7 ? '✓' : '○'} Score: {answer.score}/10</Text>
            <Text style={styles.feedbackText}>{answer.feedback}</Text>
            <View style={styles.sampleBox}>
              <Text style={styles.sampleLabel}>Sample Answer:</Text>
              <Text style={styles.sampleText}>{currentQ.sampleAnswer}</Text>
            </View>
            <Button
              title={quizIndex < session.questionIds.length - 1 ? 'Next Question →' : 'Finish Quiz'}
              onPress={() => {
                if (quizIndex < session.questionIds.length - 1) {
                  setQuizIndex(i => i + 1); setShowAnswer(false); setUserInput('')
                } else { setMode('browse') }
              }}
            />
          </Card>
        )}
      </ScrollView>
    )
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Interview Quiz</Text>
      <Text style={styles.subtitle}>{total} questions available{!isPro ? ' (Free: 100 limit)' : ''}</Text>

      {jobs.length > 0 && (
        <View style={styles.chipWrap}>
          <ChipGroup
            options={[{ value: '', label: 'All Jobs' }, ...jobs.map(j => ({ value: j.id, label: j.title }))]}
            value={selectedJob}
            onChange={setSelectedJob}
          />
        </View>
      )}

      <Button title={loading ? 'Starting…' : '▶ Start Quiz'} onPress={startQuiz} loading={loading} />

      {questions.map(q => (
        <Card key={q.id} style={styles.qCard}>
          <Pressable onPress={() => toggleExpand(q)}>
            <View style={styles.qHeaderRow}>
              {q.sequenceNumber != null && <Text style={styles.qSeq}>#{q.sequenceNumber}</Text>}
              <View style={[styles.priorityBadge, { backgroundColor: PRIORITY_COLOR[q.priority] || PRIORITY_COLOR.medium }]}>
                <Text style={styles.priorityText}>{q.priority}</Text>
              </View>
              <Text style={styles.qMeta}>{q.category} · {q.difficulty}</Text>
            </View>
            <Text style={styles.qText}>{q.question}</Text>
          </Pressable>
          {expandedId === q.id && expandedData[q.id] && (
            <View style={styles.sampleBox}>
              <Text style={styles.sampleText}>{expandedData[q.id].sampleAnswer}</Text>
              {(expandedData[q.id].tips || []).map((tip, i) => (
                <Text key={i} style={styles.tipText}>• {tip}</Text>
              ))}
            </View>
          )}
        </Card>
      ))}

      {!isPro && (
        <Card style={styles.upgradeCard}>
          <Text style={styles.upgradeTitle}>Want all {total}+ questions?</Text>
          <Text style={styles.upgradeDesc}>Upgrade to Pro to unlock the full question bank</Text>
        </Card>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  subtitle: { color: colors.textMuted, fontSize: 12, marginTop: -spacing.sm },
  chipWrap: { marginVertical: spacing.xs },
  qCard: { gap: spacing.xs },
  qHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  qSeq: { fontSize: 11, color: colors.textFaint, fontFamily: 'monospace' },
  priorityBadge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.xl },
  priorityText: { fontSize: 10, fontWeight: '700', color: colors.text, textTransform: 'capitalize' },
  qMeta: { fontSize: 11, color: colors.textFaint, textTransform: 'capitalize' },
  qText: { fontSize: 13, fontWeight: '600', color: colors.text, lineHeight: 19 },
  sampleBox: { marginTop: spacing.sm, backgroundColor: '#eff6ff', borderRadius: radius.md, padding: spacing.md },
  sampleLabel: { color: colors.primary, fontWeight: '700', fontSize: 12, marginBottom: spacing.xs },
  sampleText: { color: colors.text, fontSize: 13, lineHeight: 19 },
  tipText: { color: colors.textMuted, fontSize: 12, marginTop: spacing.xs },
  answerInput: { height: 110, textAlignVertical: 'top', marginBottom: spacing.sm },
  rowGap: { flexDirection: 'row', gap: spacing.sm },
  quizHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progress: { fontSize: 13, color: colors.textMuted },
  questionText: { fontSize: 16, fontWeight: '600', color: colors.text, lineHeight: 22, marginTop: spacing.sm },
  scoreText: { fontWeight: '700', fontSize: 16, color: colors.text, marginBottom: spacing.sm },
  feedbackText: { fontSize: 13, color: colors.text, backgroundColor: '#f8fafc', padding: spacing.md, borderRadius: radius.md },
  upgradeCard: { alignItems: 'center', backgroundColor: colors.primarySoft },
  upgradeTitle: { fontWeight: '700', color: colors.text },
  upgradeDesc: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
})
