import React from 'react'
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native'
import { useRouter } from 'expo-router'

export default function HomeScreen() {
  const router = useRouter()

  const features = [
    { emoji: '🎯', title: 'AI Profile Analysis', desc: 'Upload resume, link social profiles' },
    { emoji: '📚', title: '900+ Quiz Questions', desc: 'Driving-test style practice' },
    { emoji: '🤖', title: 'Virtual Interview', desc: 'Multi-role AI interviewers' },
  ]

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Text style={styles.appName}>InterviewAce</Text>
        <Text style={styles.tagline}>Master Every Interview{'\n'}with AI Coaching</Text>
        <Text style={styles.langs}>EN · DE · 中文</Text>

        <TouchableOpacity style={styles.primaryBtn} onPress={() => router.push('/register')}>
          <Text style={styles.primaryBtnText}>Get Started Free</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryBtn} onPress={() => router.push('/login')}>
          <Text style={styles.secondaryBtnText}>Sign In</Text>
        </TouchableOpacity>
      </View>

      {features.map(f => (
        <View key={f.title} style={styles.featureCard}>
          <Text style={styles.featureEmoji}>{f.emoji}</Text>
          <View>
            <Text style={styles.featureTitle}>{f.title}</Text>
            <Text style={styles.featureDesc}>{f.desc}</Text>
          </View>
        </View>
      ))}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 24 },
  hero: { alignItems: 'center', paddingVertical: 40 },
  appName: { fontSize: 32, fontWeight: '800', color: '#1e3a8a', marginBottom: 12 },
  tagline: { fontSize: 20, fontWeight: '600', textAlign: 'center', color: '#1e40af', marginBottom: 8 },
  langs: { color: '#93c5fd', marginBottom: 32 },
  primaryBtn: { backgroundColor: '#2563eb', paddingHorizontal: 40, paddingVertical: 16, borderRadius: 16, width: '100%', alignItems: 'center', marginBottom: 12 },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  secondaryBtn: { borderWidth: 1.5, borderColor: '#bfdbfe', paddingHorizontal: 40, paddingVertical: 14, borderRadius: 16, width: '100%', alignItems: 'center' },
  secondaryBtnText: { color: '#2563eb', fontWeight: '600', fontSize: 16 },
  featureCard: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 2 },
  featureEmoji: { fontSize: 36 },
  featureTitle: { fontWeight: '700', fontSize: 15, color: '#1e293b' },
  featureDesc: { color: '#64748b', fontSize: 13, marginTop: 2 },
})
