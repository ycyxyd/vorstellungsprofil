import React from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { Link } from 'expo-router'
import { Button } from '../src/components/Button'
import { Card } from '../src/components/Card'
import { colors, radius, spacing } from '../src/lib/theme'
import { useAuthStore } from '../src/lib/store'

const FEATURES = [
  { emoji: '🎯', title: 'AI Profile Analysis', desc: 'Upload your resume, link LinkedIn/XING. AI analyses your fit for the target role.' },
  { emoji: '📚', title: '900+ Interview Questions', desc: 'Quiz mode like a driving test. Random or sequential, categorized by importance.' },
  { emoji: '🤖', title: 'Virtual Interview Panel', desc: 'Face HR, your future manager, a domain expert, and the CEO. Detailed scoring.' },
]

export default function LandingScreen() {
  const isAuthenticated = useAuthStore(s => s.isAuthenticated())

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Text style={styles.badge}>AI-Powered · 3 Languages · Virtual Interviewers</Text>
        <Text style={styles.appName}>InterviewAce</Text>
        <Text style={styles.tagline}>Ace Every{'\n'}Interview</Text>
        <Text style={styles.subtitle}>
          Practice with AI interviewers in English, Deutsch, and 中文. Get personalized coaching
          based on your resume and target role.
        </Text>

        {isAuthenticated ? (
          <Link href="/dashboard" asChild>
            <Button title="Go to Dashboard" onPress={() => {}} />
          </Link>
        ) : (
          <View style={styles.ctaRow}>
            <Link href="/register" asChild>
              <Button title="Start Free — No Credit Card" onPress={() => {}} />
            </Link>
            <Link href="/login" asChild>
              <Button title="Sign In" variant="secondary" onPress={() => {}} />
            </Link>
          </View>
        )}
      </View>

      {FEATURES.map(f => (
        <Card key={f.title} style={styles.featureCard}>
          <Text style={styles.featureEmoji}>{f.emoji}</Text>
          <View style={styles.featureText}>
            <Text style={styles.featureTitle}>{f.title}</Text>
            <Text style={styles.featureDesc}>{f.desc}</Text>
          </View>
        </Card>
      ))}

      <Card style={styles.pricingCard}>
        <Text style={styles.pricingTitle}>Free vs Pro</Text>
        <Text style={styles.pricingLine}>✓ Free: 1 interview/week · 100 quiz questions</Text>
        <Text style={styles.pricingLine}>✓ Pro (€9.99/mo): unlimited interviews, all 900+ questions</Text>
      </Card>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  hero: { alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.sm },
  badge: {
    fontSize: 12, fontWeight: '600', color: colors.primary, backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.xl, overflow: 'hidden',
  },
  appName: { fontSize: 22, fontWeight: '800', color: colors.primaryDark, marginTop: spacing.sm },
  tagline: { fontSize: 32, fontWeight: '800', textAlign: 'center', color: colors.text, lineHeight: 38 },
  subtitle: { fontSize: 15, textAlign: 'center', color: colors.textMuted, lineHeight: 22, marginBottom: spacing.md },
  ctaRow: { width: '100%', gap: spacing.sm },
  featureCard: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md, alignItems: 'flex-start' },
  featureEmoji: { fontSize: 32 },
  featureText: { flex: 1 },
  featureTitle: { fontWeight: '700', fontSize: 15, color: colors.text, marginBottom: 2 },
  featureDesc: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  pricingCard: { marginTop: spacing.sm, gap: spacing.xs },
  pricingTitle: { fontWeight: '700', fontSize: 16, color: colors.text, marginBottom: spacing.xs },
  pricingLine: { fontSize: 13, color: colors.textMuted, lineHeight: 20 },
})
