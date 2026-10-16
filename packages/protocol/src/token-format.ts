import type { Locale } from './locale.ts'

const exactCounts = {
  'zh-CN': new Intl.NumberFormat('zh-CN'),
  en: new Intl.NumberFormat('en'),
} satisfies Record<Locale, Intl.NumberFormat>

const compactCounts = new Intl.NumberFormat('en', {
  notation: 'compact',
  maximumFractionDigits: 2,
})

/** Shares the K/M scale across languages and localizes the Token unit and exact count. */
export function formatTokenCount(
  count: number,
  locale: Locale,
  notation: 'compact' | 'standard' = 'compact',
) {
  const formatter = notation === 'compact' ? compactCounts : exactCounts[locale]
  const unit = locale === 'zh-CN' ? 'Token' : count === 1 ? 'token' : 'tokens'
  return `${formatter.format(count)} ${unit}`
}
