import React from 'react'
import { Tabs } from 'expo-router'
import { AuthGuard } from '../../src/components/AuthGuard'
import { colors } from '../../src/lib/theme'

export default function AppLayout() {
  return (
    <AuthGuard>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textFaint,
        }}
      >
        <Tabs.Screen name="dashboard" options={{ title: 'Dashboard' }} />
        <Tabs.Screen name="jobs" options={{ title: 'Jobs' }} />
        <Tabs.Screen name="quiz" options={{ title: 'Quiz' }} />
        <Tabs.Screen name="interview" options={{ title: 'Interview' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      </Tabs>
    </AuthGuard>
  )
}
