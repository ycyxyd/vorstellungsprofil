import React, { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { z } from 'zod'
import { Card } from '../../../src/components/Card'
import { Input } from '../../../src/components/Input'
import { Button } from '../../../src/components/Button'
import { InlineBanner } from '../../../src/components/InlineBanner'
import { ChipGroup } from '../../../src/components/ChipGroup'
import { jobsApi } from '../../../src/lib/api'
import { colors, radius, spacing } from '../../../src/lib/theme'

const schema = z.object({
  title: z.string().min(2, 'Job title required'),
  domain: z.string(),
  description: z.string().min(20, 'Please provide a detailed job description (min 20 chars)'),
  companyName: z.string().min(1, 'Company name required'),
  companyUrl: z.string().url('Must be a valid URL').optional().or(z.literal('')),
})

const DOMAINS = [
  { value: 'software_engineering', label: 'Software Engineering' },
  { value: 'data_science', label: 'Data Science / AI' },
  { value: 'product_management', label: 'Product Management' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'sales', label: 'Sales' },
  { value: 'finance', label: 'Finance' },
  { value: 'hr', label: 'HR' },
  { value: 'operations', label: 'Operations' },
  { value: 'design', label: 'Design / UX' },
  { value: 'consulting', label: 'Consulting' },
  { value: 'healthcare', label: 'Healthcare' },
  { value: 'legal', label: 'Legal' },
  { value: 'education', label: 'Education' },
  { value: 'other', label: 'Other' },
]

export default function NewJobScreen() {
  const [title, setTitle] = useState('')
  const [domain, setDomain] = useState('other')
  const [description, setDescription] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [companyUrl, setCompanyUrl] = useState('')
  const [requirements, setRequirements] = useState<string[]>([])
  const [reqInput, setReqInput] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const addReq = () => {
    const v = reqInput.trim()
    if (v && !requirements.includes(v)) {
      setRequirements(r => [...r, v])
      setReqInput('')
    }
  }

  const onSubmit = async () => {
    const parsed = schema.safeParse({ title, domain, description, companyName, companyUrl })
    if (!parsed.success) {
      const errs: Record<string, string> = {}
      for (const issue of parsed.error.issues) errs[String(issue.path[0])] = issue.message
      setFieldErrors(errs)
      return
    }
    setFieldErrors({})
    setError('')
    setSubmitting(true)
    try {
      const job = await jobsApi.create({
        ...parsed.data,
        companyUrl: parsed.data.companyUrl || undefined,
        requirements,
      })
      const jobId = (job.data as { id: string }).id
      router.replace(`/jobs/${jobId}`)
      jobsApi.generateQuestions(jobId, 40).catch(() => {})
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } } }
      setError(err.response?.data?.error || 'Failed to create job target')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.subtitle}>AI will analyze your fit and generate tailored questions</Text>

      {error ? <InlineBanner kind="error" message={error} /> : null}

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Job Details</Text>
        <Input label="Job Title *" value={title} onChangeText={setTitle} placeholder="e.g. Senior Product Manager" error={fieldErrors.title} />

        <Text style={styles.label}>Domain *</Text>
        <View style={styles.chipWrap}>
          <ChipGroup options={DOMAINS} value={domain} onChange={setDomain} />
        </View>

        <Input
          label="Job Description *" value={description} onChangeText={setDescription}
          placeholder="Paste the full job description here…" multiline numberOfLines={6}
          style={styles.textarea} error={fieldErrors.description}
        />

        <Text style={styles.label}>Key Requirements</Text>
        <View style={styles.reqRow}>
          <Input
            value={reqInput} onChangeText={setReqInput} placeholder="e.g. 5 years Python experience"
            style={styles.reqInput} onSubmitEditing={addReq}
          />
          <Pressable onPress={addReq} style={styles.addBtn}><Text style={styles.addBtnText}>+</Text></Pressable>
        </View>
        {requirements.length > 0 && (
          <View style={styles.reqWrap}>
            {requirements.map(r => (
              <Pressable key={r} onPress={() => setRequirements(rs => rs.filter(x => x !== r))} style={styles.reqChip}>
                <Text style={styles.reqChipText}>{r} ✕</Text>
              </Pressable>
            ))}
          </View>
        )}
      </Card>

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Company Info</Text>
        <Input label="Company Name *" value={companyName} onChangeText={setCompanyName} placeholder="e.g. Siemens AG" error={fieldErrors.companyName} />
        <Input
          label="Company Website (optional)" value={companyUrl} onChangeText={setCompanyUrl}
          placeholder="https://company.com" autoCapitalize="none" keyboardType="url"
          error={fieldErrors.companyUrl}
        />
        <Text style={styles.hint}>AI will read the website to understand company culture and values</Text>
      </Card>

      <Button
        title={submitting ? 'Creating…' : '→ Create Job Target & Generate Questions'}
        onPress={onSubmit}
        loading={submitting}
      />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  subtitle: { color: colors.textMuted, fontSize: 13, marginBottom: spacing.xs },
  card: { gap: spacing.sm },
  cardTitle: { fontWeight: '700', color: colors.text, fontSize: 15, marginBottom: spacing.xs },
  label: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: spacing.sm },
  chipWrap: { marginBottom: spacing.sm },
  textarea: { height: 120, textAlignVertical: 'top' },
  reqRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  reqInput: { flex: 1 },
  addBtn: {
    width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  addBtnText: { color: colors.primary, fontWeight: '800', fontSize: 18 },
  reqWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  reqChip: { backgroundColor: colors.primarySoft, borderRadius: radius.xl, paddingHorizontal: spacing.sm, paddingVertical: 4 },
  reqChipText: { color: colors.primary, fontSize: 11, fontWeight: '600' },
  hint: { color: colors.textFaint, fontSize: 11 },
})
