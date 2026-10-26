import { useId, useState } from 'react'
import type { ToolApproval, ToolRequest } from '@hala/protocol'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './components/collapsible.js'
import { ChevronDown } from 'lucide-react'
import { useLocale } from './locale.js'
import { Button } from './primitives.js'

/** Displays a pending tool call and submits a one-time operator decision. */
export function ToolApprovalCard({
  approval,
  call,
  decide,
}: {
  approval: ToolApproval
  call?: ToolRequest
  decide: (allow: boolean) => Promise<void>
}) {
  const { t, errorText } = useLocale()
  const title = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  const { target } = approval
  const operation =
    target.kind === 'file'
      ? t(target.operation === 'create' ? 'approvalCreateFile' : 'approvalEditFile')
      : t(target.kind === 'computer' ? 'approvalComputerUse' : 'approvalCallMcp')
  const destination =
    target.kind === 'file'
      ? target.path
      : target.kind === 'computer'
        ? target.tool
        : `${target.server} / ${target.tool}`
  async function submit(allow: boolean) {
    if (busy) return
    setBusy(true)
    setError(undefined)
    try {
      await decide(allow)
    } catch (failure) {
      setError(failure)
      setBusy(false)
    }
  }
  let args = call?.args
  if (args) {
    try {
      args = JSON.stringify(JSON.parse(args), null, 2)
    } catch {
      /* Preserve literal arguments. */
    }
  }
  return (
    <section className="ha-tool-approval" aria-labelledby={title}>
      <h3 id={title}>{t('approvalHeading')}</h3>
      <p>
        {operation} <code>{destination}</code>
      </p>
      {args && (
        <Collapsible>
          <CollapsibleTrigger render={<Button variant="ghost" size="sm" />}>
            <ChevronDown data-icon="inline-start" aria-hidden="true" />
            {t('toolArguments')}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <pre>{args}</pre>
          </CollapsibleContent>
        </Collapsible>
      )}
      {error !== undefined && (
        <p role="alert" className="ha-failure">
          {errorText(error)}
        </p>
      )}
      <div className="ha-extension-actions">
        <Button size="sm" disabled={busy} onClick={() => void submit(true)}>
          {t('approvalAllowOnce')}
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void submit(false)}>
          {t('approvalDecline')}
        </Button>
      </div>
    </section>
  )
}
