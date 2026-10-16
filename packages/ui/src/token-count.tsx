import { useLocale } from './locale.js'

/** Shows a compact Token count with the exact value available on hover and to assistive technology. */
export function TokenCount({ value }: { value: number }) {
  const { formatTokens } = useLocale()
  const exact = formatTokens(value)
  const compact = formatTokens(value, 'compact')
  if (compact === exact) return <span className="whitespace-nowrap">{exact}</span>

  return (
    <span className="whitespace-nowrap" title={exact}>
      <span aria-hidden="true">{compact}</span>
      <span className="sr-only">{exact}</span>
    </span>
  )
}
