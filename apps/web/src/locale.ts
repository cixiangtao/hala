import { locales, preferredLocale, type Locale } from '@hala/protocol'
import { copyFor } from '@hala/ui'

const preferenceKey = 'hala.locale'

/** Reuses the saved language or selects the first supported browser preference. */
export function loadLocale(): Locale {
  try {
    const saved = localStorage.getItem(preferenceKey)
    const locale = locales.find((value) => value === saved)
    if (locale) return locale
  } catch {
    // Storage can be disabled in the browser.
  }
  return preferredLocale(navigator.languages)
}

/** Remembers an explicit choice on this browser. */
export function saveLocale(locale: Locale) {
  try {
    localStorage.setItem(preferenceKey, locale)
  } catch {
    // The selection can still take effect for this page.
  }
}

export function setDocumentLocale(locale: Locale) {
  document.documentElement.lang = locale
  document.title = copyFor(locale)('appTitle')
}
