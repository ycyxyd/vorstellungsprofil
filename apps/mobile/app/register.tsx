import React, { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Link, router } from 'expo-router'
import { z } from 'zod'
import { Input } from '../src/components/Input'
import { Button } from '../src/components/Button'
import { InlineBanner } from '../src/components/InlineBanner'
import { ChipGroup } from '../src/components/ChipGroup'
import { authApi } from '../src/lib/api'
import { useAuthStore } from '../src/lib/store'
import { colors, spacing } from '../src/lib/theme'
import type { Language } from '@interviewace/shared'

const schema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  language: z.enum(['en', 'de', 'zh']),
})

const LANGUAGES: Array<{ value: Language; label: string }> = [
  { value: 'en', label: 'English' },
  { value: 'de', label: 'Deutsch' },
  { value: 'zh', label: '中文' },
]

export default function RegisterScreen() {
  const setAuth = useAuthStore(s => s.setAuth)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [language, setLanguage] = useState<Language>('en')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const onSubmit = async () => {
    const parsed = schema.safeParse({ name, email, password, language })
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
      const res = await authApi.register(parsed.data)
      setAuth(res.data.user as Parameters<typeof setAuth>[0], res.data.token)
      router.replace('/dashboard')
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } } }
      setError(err.response?.data?.error || 'Registration failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Interview<Text style={{ color: colors.primary }}>Ace</Text></Text>
        <Text style={styles.subtitle}>Create your free account</Text>

        {error ? <InlineBanner kind="error" message={error} /> : null}

        <Input label="Full Name" value={name} onChangeText={setName} placeholder="Your Name" error={fieldErrors.name} />
        <Input
          label="Email" value={email} onChangeText={setEmail}
          autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com"
          error={fieldErrors.email}
        />
        <Input
          label="Password" value={password} onChangeText={setPassword}
          secureTextEntry placeholder="Min. 8 characters" error={fieldErrors.password}
        />

        <Text style={styles.label}>Interview Language</Text>
        <View style={styles.chipWrap}>
          <ChipGroup options={LANGUAGES} value={language} onChange={setLanguage} />
        </View>

        <Button title={submitting ? 'Creating account...' : 'Create Free Account'} onPress={onSubmit} loading={submitting} />

        <Text style={styles.hint}>Free: 1 virtual interview/week · 100 quiz questions</Text>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already have an account? </Text>
          <Link href="/login" style={styles.link}>Sign in</Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl },
  title: { fontSize: 26, fontWeight: '800', color: colors.primaryDark, textAlign: 'center' },
  subtitle: { color: colors.textMuted, textAlign: 'center', marginTop: spacing.xs, marginBottom: spacing.xl },
  label: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: spacing.sm },
  chipWrap: { marginBottom: spacing.lg },
  hint: { textAlign: 'center', color: colors.textFaint, fontSize: 12, marginTop: spacing.md },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.md },
  footerText: { color: colors.textMuted, fontSize: 13 },
  link: { color: colors.primary, fontWeight: '600', fontSize: 13 },
})
