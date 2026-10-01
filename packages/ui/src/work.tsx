import { useLocale } from './locale.js'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { workArtifacts, workBrief, type Run } from '@hala/protocol'
import { Markdown } from './markdown.js'
import { Button } from './primitives.js'

/** Starts a Work task from the latest completed Chat turn. */
export function WorkAction({
  busy,
  disabled,
  onStart,
}: {
  busy: boolean
  disabled?: boolean
  onStart: () => void
}) {
  const { t } = useLocale()
  return (
    <Button
      className="ha-work-action"
      variant="outline"
      size="sm"
      disabled={busy || disabled}
      onClick={onStart}
    >
      {busy ? t('handoffPending') : t('handoffToWork')}
      <ArrowRight data-icon="inline-end" aria-hidden="true" />
    </Button>
  )
}

/** Renders the original brief and confirmed deliverables across the task's turns. */
export function WorkTask({ runs, sourceHref }: { runs: readonly Run[]; sourceHref?: string }) {
  const { t } = useLocale()
  const first = runs[0]
  if (!first) return null
  const brief = workBrief(first)
  const files = workArtifacts(runs)
  return (
    <section className="ha-work-task">
      <header className="ha-work-header">
        {sourceHref && (
          <a href={sourceHref}>
            <ArrowLeft size={15} aria-hidden="true" />
            {t('originalConversation')}
          </a>
        )}
        <h1>{t('workTask')}</h1>
      </header>
      {brief && (
        <section>
          <h2>{t('taskBrief')}</h2>
          <Markdown>{brief}</Markdown>
        </section>
      )}
      {files.length > 0 && (
        <section>
          <h2>{t('deliverables')}</h2>
          <ul>
            {files.map((file) => (
              <li key={file}>
                <code>{file}</code>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  )
}
