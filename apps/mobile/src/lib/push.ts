import { Platform } from 'react-native'
import * as Device from 'expo-device'
import * as Notifications from 'expo-notifications'
import Constants from 'expo-constants'
import { api } from './api'

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

export type PushRegistrationResult =
  | { status: 'registered'; token: string }
  | { status: 'denied' }
  | { status: 'unsupported'; reason: string }

// Registers this device for push and stores the token server-side. Returns a discriminated result
// rather than throwing, so the caller can show the right UI for "user said no" vs "can't work here".
export async function registerForPush(): Promise<PushRegistrationResult> {
  // Push tokens can't be issued to simulators/emulators — only real hardware.
  if (!Device.isDevice) {
    return { status: 'unsupported', reason: 'Push notifications require a physical device.' }
  }

  const existing = await Notifications.getPermissionsAsync()
  let granted = existing.granted
  if (!granted && existing.canAskAgain) {
    granted = (await Notifications.requestPermissionsAsync()).granted
  }
  if (!granted) return { status: 'denied' }

  if (Platform.OS === 'android') {
    // Android 8+ drops notifications that don't belong to a channel.
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.DEFAULT,
    })
  }

  // EAS builds need the projectId passed explicitly; it isn't inferable outside Expo Go.
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId

  const { data: token } = await Notifications.getExpoPushTokenAsync(
    projectId ? { projectId } : undefined
  )

  await api.post('/api/notifications/subscribe', { platform: 'expo', token })
  return { status: 'registered', token }
}

export async function unregisterFromPush(token: string): Promise<void> {
  await api.post('/api/notifications/unsubscribe', { token })
}
