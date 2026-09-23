import { ArrowLeft, ArrowRight, Square } from 'lucide-react'
import type { Run } from '@hala/protocol'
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

/** Renders the persisted handoff brief and paths confirmed by the document creation tool. */
export function WorkTask({
  run,
  sourceHref,
  onCancel,
}: {
  run: Run
  sourceHref?: string
  onCancel: () => void
}) {
  const brief = run.events.find((event) => event.kind === 'brief')?.text
  const files = run.events.flatMap((event) =>
    event.kind === 'result' && event.artifact ? [event.artifact] : [],
  )
  return (
    <section className="ha-work-task">
      <header className="ha-work-header">
        <div>
          {sourceHref && (
            <a href={sourceHref}>
              <ArrowLeft size={15} aria-hidden="true" />
              原对话
            </a>
          )}
          <h1>Work 任务</h1>
        </div>
        {run.status === 'running' && (
          <Button variant="outline" size="sm" onClick={onCancel}>
            <Square data-icon="inline-start" aria-hidden="true" />
            停止运行
          </Button>
        )}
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
