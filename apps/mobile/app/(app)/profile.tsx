import React, { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { Card } from '../../src/components/Card'
import { Input } from '../../src/components/Input'
import { Button } from '../../src/components/Button'
import { InlineBanner } from '../../src/components/InlineBanner'
import { ChipGroup } from '../../src/components/ChipGroup'
import { PageLoader } from '../../src/components/LoadingSpinner'
import { profileApi } from '../../src/lib/api'
import { registerForPush } from '../../src/lib/push'
import { useAuthStore } from '../../src/lib/store'
import { colors, radius, spacing } from '../../src/lib/theme'

type Profile = {
  resumeText?: string
  linkedinUrl?: string
  xingUrl?: string
  facebookUrl?: string
  personalWebsiteUrl?: string
  parsedSkills?: string[]
}

type Tab = 'resume' | 'links'

const LINK_FIELDS: Array<{ key: keyof Profile; label: string; placeholder: string }> = [
  { key: 'linkedinUrl', label: 'LinkedIn URL', placeholder: 'https://linkedin.com/in/yourname' },
  { key: 'xingUrl', label: 'XING URL', placeholder: 'https://www.xing.com/profile/yourname' },
  { key: 'facebookUrl', label: 'Facebook URL', placeholder: 'https://facebook.com/yourname' },
  { key: 'personalWebsiteUrl', label: 'Personal Website', placeholder: 'https://yourname.com' },
]

export default function ProfileScreen() {
  const user = useAuthStore(s => s.user)
  const clearAuth = useAuthStore(s => s.clearAuth)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('resume')
  const [resumeText, setResumeText] = useState('')
  const [importUrl, setImportUrl] = useState('')
  const [parsing, setParsing] = useState(false)
  const [importing, setImporting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  const [pushEnabled, setPushEnabled] = useState(false)
  const [message, setMessage] = useState<{ kind: 'success' | 'error' | 'warning'; text: string } | null>(null)

  useEffect(() => {
    profileApi.get()
      .then(r => {
        setProfile(r.data)
        setResumeText((r.data as Profile)?.resumeText || '')
      })
      .catch(() => setMessage({ kind: 'error', text: 'Could not load profile' }))
      .finally(() => setLoading(false))
  }, [])

  const parseResume = async () => {
    if (!resumeText.trim()) { setMessage({ kind: 'warning', text: 'Please paste your resume text first' }); return }
    setParsing(true)
    setMessage(null)
    try {
      const r = await profileApi.uploadResume(resumeText)
      setProfile(r.data.profile as Profile)
      setMessage({ kind: 'success', text: `Resume parsed! Found ${r.data.parsed?.skills?.length || 0} skills.` })
    } catch {
      setMessage({ kind: 'error', text: 'Resume parsing failed. Please try again.' })
    } finally { setParsing(false) }
  }

  const importFromUrl = async () => {
    if (!importUrl.trim()) { setMessage({ kind: 'warning', text: 'Please enter a URL' }); return }
    setImporting(true)
    setMessage(null)
    try {
      const r = await profileApi.importFromUrl(importUrl)
      setProfile(r.data.profile as Profile)
      setResumeText((r.data.profile as Profile)?.resumeText || '')
      setImportUrl('')
      setMessage({ kind: 'success', text: 'Profile imported from URL!' })
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } } }
      setMessage({ kind: 'error', text: err.response?.data?.error || 'Could not import from that URL' })
    } finally { setImporting(false) }
  }

  const enablePush = async () => {
    setPushBusy(true)
    setMessage(null)
    try {
      const result = await registerForPush()
      if (result.status === 'registered') {
        setPushEnabled(true)
        setMessage({ kind: 'success', text: 'Notifications enabled for this device.' })
      } else if (result.status === 'denied') {
        setMessage({ kind: 'warning', text: 'Notifications are blocked. Enable them in your device settings to get reminders.' })
      } else {
        setMessage({ kind: 'warning', text: result.reason })
      }
    } catch {
      setMessage({ kind: 'error', text: 'Could not enable notifications. Please try again.' })
    } finally { setPushBusy(false) }
  }

  const saveLinks = async () => {
    setSaving(true)
    setMessage(null)
    try {
      const updated = await profileApi.update({
        linkedinUrl: profile?.linkedinUrl || undefined,
        xingUrl: profile?.xingUrl || undefined,
        facebookUrl: profile?.facebookUrl || undefined,
        personalWebsiteUrl: profile?.personalWebsiteUrl || undefined,
      })
      setProfile(updated.data as Profile)
      setMessage({ kind: 'success', text: 'Profile links saved!' })
    } catch {
      setMessage({ kind: 'error', text: 'Failed to save links' })
    } finally { setSaving(false) }
  }

  if (loading) return <PageLoader />

  const skills = profile?.parsedSkills || []

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{user?.name?.[0]?.toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.userName}>{user?.name}</Text>
          <Text style={styles.userTier}>{user?.subscriptionTier}</Text>
        </View>
        <Button title="Sign Out" variant="secondary" onPress={clearAuth} />
      </View>

      {message && <InlineBanner kind={message.kind} message={message.text} />}

      <Card style={styles.importCard}>
        <Text style={styles.cardTitle}>Notifications</Text>
        <Text style={styles.cardDesc}>
          Get reminded when your fit analysis is ready, your weekly interview resets, and when quiz
          questions are due for review.
        </Text>
        <Button
          title={pushEnabled ? '✓ Notifications enabled' : pushBusy ? 'Enabling…' : 'Enable notifications'}
          variant={pushEnabled ? 'secondary' : 'primary'}
          onPress={enablePush}
          loading={pushBusy}
          disabled={pushEnabled}
        />
      </Card>

      <Card style={styles.importCard}>
        <Text style={styles.cardTitle}>Import from Social Profile</Text>
        <Text style={styles.cardDesc}>Paste your LinkedIn, XING, or personal website URL to auto-import</Text>
        <Input value={importUrl} onChangeText={setImportUrl} placeholder="https://www.linkedin.com/in/your-name" autoCapitalize="none" />
        <Button title={importing ? 'Importing…' : 'Import'} onPress={importFromUrl} loading={importing} />
      </Card>

      <View style={styles.tabRow}>
        <ChipGroup
          options={[{ value: 'resume', label: 'Resume / CV' }, { value: 'links', label: 'Social Links' }]}
          value={tab}
          onChange={setTab}
        />
      </View>

      {tab === 'resume' && (
        <Card>
          <Text style={styles.cardTitle}>Resume Text</Text>
          <Text style={styles.cardDesc}>Paste your complete CV/resume text. AI will extract skills, experience, and education.</Text>
          <Input
            value={resumeText}
            onChangeText={setResumeText}
            placeholder="Paste your entire resume here…"
            multiline
            numberOfLines={10}
            style={styles.textarea}
          />
          <Text style={styles.charCount}>{resumeText.length} characters</Text>
          <Button title={parsing ? 'Analyzing…' : '→ Parse with AI'} onPress={parseResume} loading={parsing} />

          {skills.length > 0 && (
            <View style={styles.skillsBox}>
              <Text style={styles.skillsTitle}>✓ {skills.length} Skills detected</Text>
              <View style={styles.skillsWrap}>
                {skills.map(s => (
                  <View key={s} style={styles.skillChip}><Text style={styles.skillChipText}>{s}</Text></View>
                ))}
              </View>
            </View>
          )}
        </Card>
      )}

      {tab === 'links' && (
        <Card>
          {LINK_FIELDS.map(field => (
            <Input
              key={field.key}
              label={field.label}
              value={(profile?.[field.key] as string) || ''}
              onChangeText={v => setProfile(p => ({ ...p, [field.key]: v }))}
              placeholder={field.placeholder}
              autoCapitalize="none"
              keyboardType="url"
            />
          ))}
          <Button title={saving ? 'Saving…' : 'Save Links'} onPress={saveLinks} loading={saving} />
        </Card>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.primary, fontWeight: '800', fontSize: 16 },
  userName: { fontWeight: '700', color: colors.text, fontSize: 15 },
  userTier: { color: colors.textMuted, fontSize: 12, textTransform: 'capitalize' },
  importCard: { gap: spacing.sm },
  cardTitle: { fontWeight: '700', color: colors.text, fontSize: 15, marginBottom: 2 },
  cardDesc: { color: colors.textMuted, fontSize: 12, marginBottom: spacing.sm, lineHeight: 17 },
  tabRow: { marginVertical: spacing.xs },
  textarea: { height: 180, textAlignVertical: 'top', fontFamily: 'monospace', fontSize: 12, marginBottom: spacing.xs },
  charCount: { color: colors.textFaint, fontSize: 11, marginBottom: spacing.sm },
  skillsBox: { marginTop: spacing.md, backgroundColor: colors.successBg, borderWidth: 1, borderColor: colors.successBorder, borderRadius: radius.md, padding: spacing.md },
  skillsTitle: { color: colors.success, fontWeight: '700', fontSize: 13, marginBottom: spacing.sm },
  skillsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  skillChip: { backgroundColor: '#dcfce7', borderRadius: radius.xl, paddingHorizontal: spacing.sm, paddingVertical: 4 },
  skillChipText: { color: colors.success, fontSize: 11, fontWeight: '600' },
})
