import { api } from './api'

export type PushRegistrationResult =
  | { status: 'registered' }
  | { status: 'denied' }
  | { status: 'unsupported'; reason: string }

// The VAPID public key travels as base64url in JSON but the Push API wants raw bytes.
// Typed as Uint8Array<ArrayBuffer> (not the default Uint8Array<ArrayBufferLike>) because
// applicationServerKey requires a BufferSource backed by a real ArrayBuffer, and TS 5.7+
// distinguishes the two.
function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = window.atob(base64)
  const output = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i)
  return output
}

export async function registerForWebPush(): Promise<PushRegistrationResult> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return { status: 'unsupported', reason: 'This browser does not support push notifications.' }
  }

  // Ask the server for the key first: if web push isn't configured there's no point prompting the
  // user for permission we can't act on (the endpoint 503s rather than returning a fake key).
  let publicKey: string
  try {
    const res = await api.get<{ publicKey: string }>('/api/notifications/vapid-public-key')
    publicKey = res.data.publicKey
  } catch {
    return { status: 'unsupported', reason: 'Push notifications are not configured on the server yet.' }
  }

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return { status: 'denied' }

  const registration = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready

  const existing = await registration.pushManager.getSubscription()
  const subscription = existing ?? await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  })

  await api.post('/api/notifications/subscribe', {
    platform: 'web',
    subscription: subscription.toJSON(),
  })

  return { status: 'registered' }
}

export async function unregisterFromWebPush(): Promise<void> {
  if (!('serviceWorker' in navigator)) return
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return

  await api.post('/api/notifications/unsubscribe', { endpoint: subscription.endpoint })
  await subscription.unsubscribe()
}
