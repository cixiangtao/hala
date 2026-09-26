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
  return (
    <Button
      className="ha-work-action"
      variant="outline"
      size="sm"
      disabled={busy || disabled}
      onClick={onStart}
    >
      {busy ? '正在转到 Work…' : '去 Work 执行'}
      <ArrowRight data-icon="inline-end" aria-hidden="true" />
    </Button>
  )
}

/** Renders the original brief and confirmed deliverables across the task's turns. */
export function WorkTask({ runs, sourceHref }: { runs: readonly Run[]; sourceHref?: string }) {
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
            原对话
          </a>
        )}
        <h1>Work 任务</h1>
      </header>
      {brief && (
        <section>
          <h2>任务说明</h2>
          <Markdown>{brief}</Markdown>
        </section>
      )}
      {files.length > 0 && (
        <section>
          <h2>交付文件</h2>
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
