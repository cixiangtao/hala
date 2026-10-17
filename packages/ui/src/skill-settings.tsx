import { BookOpen } from 'lucide-react'
import type { SkillSummary } from '@hala/protocol'
import { Alert } from './layout.js'
import { useLocale } from './locale.js'
import { Button } from './primitives.js'
import { useSettingsItems } from './settings-items.js'

/** Lists skills resolved for the active workspace and selects one for the next draft. */
export function SkillSettingsPanel({
  workspace,
  load,
  change,
  onUse,
}: {
  workspace: string
  load: (signal: AbortSignal) => Promise<SkillSummary[]>
  change: (name: string, enabled: boolean, signal: AbortSignal) => Promise<SkillSummary[]>
  onUse: (name: string) => void
}) {
  const { t, errorText } = useLocale()
  const state = useSettingsItems(load)
  return (
    <div className="ha-extension-list">
      <p className="ha-settings-hint">{t('skillScope', { workspace })}</p>
      {state.error !== undefined && (
        <Alert>
          {errorText(state.error)}{' '}
          <Button variant="ghost" size="sm" onClick={() => state.reload()}>
            {t('connectionReload')}
          </Button>
        </Alert>
      )}
      {!state.items && !state.error && <output>{t('connectionLoading')}</output>}
      {state.items?.length === 0 && <p className="ha-settings-hint">{t('skillListEmpty')}</p>}
      <ul className="ha-connections" aria-label={t('skillSettings')}>
        {state.items?.map(({ name, description, source, enabled, plugin }) => (
          <li className="ha-connection" key={name}>
            <div className="ha-connection-row ha-extension-row">
              <div className="ha-connection-symbol">
                <BookOpen size={18} aria-hidden="true" />
              </div>
              <div className="ha-connection-info">
                <strong>{name}</strong>
                <span className="ha-connection-status" data-configured={enabled}>
                  {plugin ?? t(source === 'workspace' ? 'skillFromWorkspace' : 'skillFromGlobal')} ·{' '}
                  {t(enabled ? 'extensionEnabled' : 'extensionDisabled')}
                </span>
                <span className="ha-settings-hint">{description}</span>
              </div>
            </div>
            <div className="ha-extension-actions">
              {enabled && (
                <Button size="sm" variant="outline" onClick={() => onUse(name)}>
                  {t('skillUse')}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={state.busy}
                onClick={() => void state.run((signal) => change(name, !enabled, signal), state.replace)}
              >
                {t(enabled ? 'disableExtension' : 'enableExtension')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
