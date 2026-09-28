/** Supported presentation locales shared by clients and the local service. */
export const locales = ['zh-CN', 'en'] as const
export type Locale = (typeof locales)[number]
export const defaultLocale: Locale = 'zh-CN'

function supportedLocale(language: string): Locale | undefined {
  const primary = language.trim().toLowerCase().split('-')[0]
  if (primary === 'zh') return 'zh-CN'
  if (primary === 'en') return 'en'
}

/** Selects the first supported browser preference, skipping unsupported languages. */
export function preferredLocale(languages: readonly string[]): Locale {
  for (const language of languages) {
    const locale = supportedLocale(language)
    if (locale) return locale
  }
  return defaultLocale
}

/** Negotiates supported Accept-Language ranges by quality, with a Chinese fallback. */
export function requestLocale(header: string | undefined): Locale {
  const preferences = (header ?? '')
    .split(',')
    .map((item) => {
      const [language, quality] = item.trim().split(/\s*;\s*q=/i)
      return { locale: supportedLocale(language), weight: quality === undefined ? 1 : Number(quality) }
    })
    .filter(({ locale, weight }) => locale && weight > 0 && weight <= 1)
    .sort((a, b) => b.weight - a.weight)
  return preferences[0]?.locale ?? defaultLocale
}
