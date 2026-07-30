import React from 'react'
import { Stack } from 'expo-router'
import { colors } from '../../../src/lib/theme'

export default function InterviewLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.primary, headerTitleStyle: { color: colors.text } }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="[id]" options={{ title: 'Interview' }} />
    </Stack>
  )
}
