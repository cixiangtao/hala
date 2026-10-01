import { useLocale } from './locale.js'
import { useState } from 'react'
import { ChartNoAxesColumnIncreasing } from 'lucide-react'
import type { ContextAnalysis } from '@hala/protocol'
import { Button, Popover } from './primitives.js'

/** Snapshot shown by the composer while the host analyzes the next request. */
export type ContextPreviewState =
  | { status: 'local' | 'loading' | 'unavailable' | 'error' }
  | { status: 'ready'; analysis: ContextAnalysis }

const categories = [
  ['instructions', 'contextInstructions'],
  ['toolDefinitions', 'contextToolDefinitions'],
  ['history', 'contextHistory'],
  ['toolHistory', 'contextToolHistory'],
  ['draft', 'contextDraft'],
] as const satisfies readonly [keyof ContextAnalysis['tokens'], string][]

const statusKeys = {
  local: 'contextLocal',
  loading: 'contextLoading',
  unavailable: 'contextUnavailable',
  error: 'contextError',
} as const

/** Shows a local estimate for the next request and its input breakdown. */
export function ContextPreview({ state, onRetry }: { state: ContextPreviewState; onRetry?: () => void }) {
  const { locale, t } = useLocale()
  const formatTokens = new Intl.NumberFormat(locale)
  const formatPercent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const [open, setOpen] = useState(false)
  const analysis = state.status === 'ready' ? state.analysis : undefined
  const total = Object.values(analysis?.tokens ?? {}).reduce((sum, amount) => sum + amount, 0)
  const capacity = analysis?.contextWindow
  const ratio = capacity ? total / capacity : 0
  const percent = ratio > 0 && ratio < 0.001 ? '<' + formatPercent.format(0.001) : formatPercent.format(ratio)
  return (
    <Popover
      label={t('contextAnalysis')}
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button
          className="ha-context-trigger"
          variant="ghost"
          aria-label={t('contextAnalysis')}
          title={t('contextAnalysis')}
        >
          <ChartNoAxesColumnIncreasing data-icon="inline-start" aria-hidden="true" />
          <span>{capacity ? percent : t('context')}</span>
        </Button>
      }
    >
      <div className="ha-context-panel">
        <h2>{t('contextAnalysis')}</h2>
        {state.status === 'ready' ? (
          <>
            <div className="ha-context-total">
              <span>
                <strong>{formatTokens.format(total)}</strong>{' '}
                {t(total === 1 ? 'contextOneToken' : 'contextTotal')}
              </span>
              {capacity ? <span>{percent}</span> : null}
            </div>
            {capacity ? (
              <>
                <meter
                  className="ha-context-meter"
                  min={0}
                  max={capacity}
                  value={Math.min(total, capacity)}
                  aria-label={t('contextUsage')}
                  aria-valuetext={percent}
                />
                <p className="ha-context-note">
                  {t('contextWindow', { count: formatTokens.format(capacity) })}
                </p>
              </>
            ) : (
              <p className="ha-context-note">{t('contextWindowUnknown')}</p>
            )}
            <dl className="ha-context-breakdown">
              {categories.map(([key, label]) => (
                <div key={key}>
                  <dt>{t(label)}</dt>
                  <dd>{formatTokens.format(state.analysis.tokens[key])}</dd>
                </div>
              ))}
            </dl>
            <p className="ha-context-note">{t('contextDisclaimer')}</p>
          </>
        ) : (
          <>
            <output className="ha-context-note">{t(statusKeys[state.status])}</output>
            {state.status === 'error' && onRetry && (
              <Button variant="outline" size="sm" onClick={onRetry}>
                {t('contextRetry')}
              </Button>
            )}
          </>
        )}
      </div>
    </Popover>
  )
}
