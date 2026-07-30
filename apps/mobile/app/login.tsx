import React, { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Link, router } from 'expo-router'
import { z } from 'zod'
import { Input } from '../src/components/Input'
import { Button } from '../src/components/Button'
import { InlineBanner } from '../src/components/InlineBanner'
import { authApi } from '../src/lib/api'
import { useAuthStore } from '../src/lib/store'
import { colors, spacing } from '../src/lib/theme'

const schema = z.object({
  email: z.string().email('Invalid email'),
  password: z.string().min(1, 'Password required'),
})

export default function LoginScreen() {
  const setAuth = useAuthStore(s => s.setAuth)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const onSubmit = async () => {
    const parsed = schema.safeParse({ email, password })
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
      const res = await authApi.login(parsed.data.email, parsed.data.password)
      setAuth(res.data.user as Parameters<typeof setAuth>[0], res.data.token)
      router.replace('/dashboard')
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } } }
      setError(err.response?.data?.error || 'Login failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Interview<Text style={{ color: colors.primary }}>Ace</Text></Text>
        <Text style={styles.subtitle}>Sign in to your account</Text>

        {error ? <InlineBanner kind="error" message={error} /> : null}

        <Input
          label="Email" value={email} onChangeText={setEmail}
          autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com"
          error={fieldErrors.email}
        />
        <Input
          label="Password" value={password} onChangeText={setPassword}
          secureTextEntry placeholder="••••••••" error={fieldErrors.password}
        />

        <Button title={submitting ? 'Signing in...' : 'Sign In'} onPress={onSubmit} loading={submitting} />

        <View style={styles.footer}>
          <Text style={styles.footerText}>No account? </Text>
          <Link href="/register" style={styles.link}>Create one free</Link>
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
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.lg },
  footerText: { color: colors.textMuted, fontSize: 13 },
  link: { color: colors.primary, fontWeight: '600', fontSize: 13 },
})
