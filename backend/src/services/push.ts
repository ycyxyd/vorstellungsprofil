import { Expo, type ExpoPushMessage } from 'expo-server-sdk'
import webpush from 'web-push'
import { prisma } from '../db/prisma'

export interface PushPayload {
  title: string
  body: string
  url?: string
}

export class PushConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PushConfigError'
  }
}

const VAPID_SETUP_HINT =
  'Web push is not configured. Generate a real VAPID key pair with `npx web-push generate-vapid-keys` ' +
  'and set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT (a mailto: or https: URL you control) ' +
  'in your environment. Web push notifications stay disabled until these are set.'

export function isWebPushConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT)
}

export function getWebPushPublicKey(): string {
  if (!isWebPushConfigured()) throw new PushConfigError(VAPID_SETUP_HINT)
  return process.env.VAPID_PUBLIC_KEY as string
}

let vapidConfigured = false
function ensureVapidConfigured() {
  if (vapidConfigured) return
  if (!isWebPushConfigured()) throw new PushConfigError(VAPID_SETUP_HINT)
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT as string,
    process.env.VAPID_PUBLIC_KEY as string,
    process.env.VAPID_PRIVATE_KEY as string
  )
  vapidConfigured = true
}

// EXPO_ACCESS_TOKEN is only required once "enhanced security" is switched on for the Expo
// project; without it the SDK still delivers to valid tokens, so this is intentionally optional.
const expo = new Expo({ accessToken: process.env.EXPO_ACCESS_TOKEN })

async function deleteSubscription(id: string) {
  await prisma.pushSubscription.delete({ where: { id } }).catch(() => { /* already gone */ })
}

async function sendExpo(
  subs: Array<{ id: string; token: string | null }>,
  payload: PushPayload
): Promise<number> {
  const valid = subs.filter(s => s.token && Expo.isExpoPushToken(s.token))
  // A token that no longer parses as an Expo token can never receive anything again.
  for (const stale of subs.filter(s => !s.token || !Expo.isExpoPushToken(s.token))) {
    await deleteSubscription(stale.id)
  }
  if (valid.length === 0) return 0

  const messages: ExpoPushMessage[] = valid.map(s => ({
    to: s.token as string,
    sound: 'default',
    title: payload.title,
    body: payload.body,
    data: payload.url ? { url: payload.url } : {},
  }))

  const idByToken = new Map(valid.map(s => [s.token as string, s.id]))

  let sent = 0
  for (const chunk of expo.chunkPushNotifications(messages)) {
    const tickets = await expo.sendPushNotificationsAsync(chunk)
    // Expo returns tickets positionally per chunk, so index i corresponds to chunk[i].
    for (let i = 0; i < tickets.length; i++) {
      const ticket = tickets[i]
      if (ticket.status === 'ok') { sent++; continue }
      // DeviceNotRegistered means the app was uninstalled or the token rotated — drop it so we
      // stop retrying a dead endpoint on every future send.
      if (ticket.details?.error === 'DeviceNotRegistered') {
        const to = chunk[i]?.to
        const token = Array.isArray(to) ? to[0] : to
        const id = token ? idByToken.get(token) : undefined
        if (id) await deleteSubscription(id)
      }
    }
  }
  return sent
}

async function sendWeb(
  subs: Array<{ id: string; subscription: string | null }>,
  payload: PushPayload
): Promise<number> {
  ensureVapidConfigured()
  let sent = 0
  for (const sub of subs) {
    if (!sub.subscription) continue
    try {
      await webpush.sendNotification(JSON.parse(sub.subscription), JSON.stringify(payload))
      sent++
    } catch (err: unknown) {
      // 404/410 from the push service means the browser subscription is permanently gone.
      const statusCode = (err as { statusCode?: number }).statusCode
      if (statusCode === 404 || statusCode === 410) await deleteSubscription(sub.id)
    }
  }
  return sent
}

// Delivers to every device the user has registered, across both platforms. Failures on one
// platform don't block the other — a missing VAPID config shouldn't stop mobile pushes.
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<{ sent: number }> {
  const subs = await prisma.pushSubscription.findMany({ where: { userId } })
  const expoSubs = subs.filter(s => s.platform === 'expo')
  const webSubs = subs.filter(s => s.platform === 'web')

  let sent = 0
  if (expoSubs.length > 0) {
    sent += await sendExpo(expoSubs, payload).catch(() => 0)
  }
  if (webSubs.length > 0 && isWebPushConfigured()) {
    sent += await sendWeb(webSubs, payload).catch(() => 0)
  }
  return { sent }
}
