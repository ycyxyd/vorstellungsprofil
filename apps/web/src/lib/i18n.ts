import { t as sharedT, type Language } from '@interviewace/shared'

export { translations } from '@interviewace/shared'

export function t(key: string, lang: Language = 'en'): string {
  return sharedT(key, lang)
}

export function useTranslation(lang: Language) {
  return { t: (key: string) => t(key, lang) }
}
