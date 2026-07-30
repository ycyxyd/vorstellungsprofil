import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { colors, radius, spacing } from '../lib/theme'

type Kind = 'success' | 'error' | 'warning'

const KIND_STYLES: Record<Kind, { bg: string; border: string; text: string }> = {
  success: { bg: colors.successBg, border: colors.successBorder, text: colors.success },
  error: { bg: colors.dangerBg, border: colors.dangerBorder, text: colors.danger },
  warning: { bg: colors.warningBg, border: colors.warningBorder, text: colors.warning },
}

export function InlineBanner({ kind, message }: { kind: Kind; message: string }) {
  const s = KIND_STYLES[kind]
  return (
    <View style={[styles.banner, { backgroundColor: s.bg, borderColor: s.border }]}>
      <Text style={[styles.text, { color: s.text }]}>{message}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  banner: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md },
  text: { fontSize: 13, fontWeight: '500' },
})
