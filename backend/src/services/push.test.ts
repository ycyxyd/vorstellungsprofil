import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getWebPushPublicKey, isWebPushConfigured, PushConfigError } from './push'

const VAPID_VARS = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'] as const

describe('web push configuration', () => {
  const original: Record<string, string | undefined> = {}

  beforeEach(() => {
    for (const key of VAPID_VARS) {
      original[key] = process.env[key]
      delete process.env[key]
    }
  })

  afterEach(() => {
    for (const key of VAPID_VARS) {
      if (original[key] === undefined) delete process.env[key]
      else process.env[key] = original[key]
    }
  })

  it('reports unconfigured when no VAPID vars are set', () => {
    expect(isWebPushConfigured()).toBe(false)
  })

  it('reports unconfigured when only some VAPID vars are set', () => {
    process.env.VAPID_PUBLIC_KEY = 'public'
    expect(isWebPushConfigured()).toBe(false)

    process.env.VAPID_PRIVATE_KEY = 'private'
    expect(isWebPushConfigured()).toBe(false)
  })

  it('reports configured only when all three VAPID vars are set', () => {
    process.env.VAPID_PUBLIC_KEY = 'public'
    process.env.VAPID_PRIVATE_KEY = 'private'
    process.env.VAPID_SUBJECT = 'mailto:dev@example.com'
    expect(isWebPushConfigured()).toBe(true)
  })

  it('throws actionable setup guidance instead of returning a placeholder key', () => {
    expect(() => getWebPushPublicKey()).toThrow(PushConfigError)
    // The message must tell the operator how to fix it — this is the contract that keeps a
    // misconfigured deploy from silently registering undeliverable subscriptions.
    expect(() => getWebPushPublicKey()).toThrow(/web-push generate-vapid-keys/)
  })

  it('returns the real configured key once set', () => {
    process.env.VAPID_PUBLIC_KEY = 'real-public-key'
    process.env.VAPID_PRIVATE_KEY = 'real-private-key'
    process.env.VAPID_SUBJECT = 'mailto:dev@example.com'
    expect(getWebPushPublicKey()).toBe('real-public-key')
  })
})
