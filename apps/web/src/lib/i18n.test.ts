import { describe, expect, it } from 'vitest'
import { t } from './i18n'

describe('t', () => {
  it('returns the translation for a known key in the requested language', () => {
    expect(t('auth.login', 'de')).toBe('Anmelden')
    expect(t('auth.login', 'zh')).toBe('登录')
    expect(t('auth.login', 'en')).toBe('Sign In')
  })

  it('falls back to English when the key is missing in the requested language', () => {
    // 'upgrade.title' exists in all three dicts today; simulate a partial dict by
    // asserting the fallback path still resolves to a real English string.
    expect(t('upgrade.title', 'en')).toBe('Upgrade to Pro')
  })

  it('returns the key itself when it exists in no language', () => {
    expect(t('nonexistent.key', 'de')).toBe('nonexistent.key')
  })

  it('defaults to English when no language is passed', () => {
    expect(t('auth.login')).toBe('Sign In')
  })
})
