import { useState } from 'react'
import * as C from '@radix-ui/react-collapsible'
import { cn } from 'cn'
import { Activity, ChevronDown, Check, Code2, ListTree, Terminal, CircleAlert } from 'lucide-react'
import type { Run, ToolRequest } from '@hala/protocol'
import { Card } from './primitives.js'
import { statusText } from './conversation.js'

export function ToolCallDetails({
  call,
  result,
  failed = false,
}: {
  call: ToolRequest
  result?: string
  failed?: boolean
}) {
  let args = call.args
  try {
    args = JSON.stringify(JSON.parse(args), null, 2)
  } catch {
    /* Preserve malformed model output for inspection. */
  }
  return (
    <C.Root className="ha-tool">
      <C.Trigger className="ha-tool-trigger">
        <Terminal size={14} />
        <code>{call.name}</code>
        <span className={cn(failed && 'ha-failure')}>
          {failed ? '失败' : result === undefined ? '运行中' : '完成'}
        </span>
        <ChevronDown size={14} />
      </C.Trigger>
      <C.Content className="ha-tool-body">
        <b>参数</b>
        <pre>{args}</pre>
        <b>返回值</b>
        <pre>{result ?? '等待返回…'}</pre>
      </C.Content>
    </C.Root>
  )
}
export function RunTimeline({ run }: { run?: Run }) {
  if (!run)
    return (
      <div className="ha-trace-empty">
        <ListTree size={28} />
        <h3>等待首次运行</h3>
        <p>发送任务后，在这里查看步骤、工具参数和返回值。</p>
      </div>
    )
  return (
    <div className="ha-timeline">
      <div className="ha-trace-status">
        <i className="ha-dot" />
        {statusText[run.status]}
        <span>{run.events.filter((e) => e.kind === 'step').length} 个步骤</span>
      </div>
      <ol>
        {run.events.map((e, i) => {
          if (e.kind === 'result') return null
          if (e.kind === 'request')
            return e.calls.map((call) => {
              const result = run.events.find((r) => r.kind === 'result' && r.id === call.id)
              return (
                <li key={call.id}>
                  <ToolCallDetails
                    call={call}
                    result={result?.kind === 'result' ? result.text : undefined}
                    failed={result?.kind === 'result' && result.failed}
                  />
                </li>
              )
            })
          return (
            <li key={i} className="ha-step">
              {e.kind === 'answer' ? (
                <>
                  <Check size={14} />
                  返回最终回答
                </>
              ) : e.kind === 'error' ? (
                <>
                  <CircleAlert size={14} />
                  {e.text}
                </>
              ) : (
                e.text
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
export function Inspector({
  run,
  tools,
}: {
  run?: Run
  tools: readonly { name: string; description: string }[]
}) {
  const [view, setView] = useState<'trace' | 'tools'>('trace')
  return (
    <div className="ha-inspector">
      <header>
        <Activity size={17} />
        <h2>运行检查器</h2>
      </header>
      <fieldset className="ha-tabs" aria-label="检查器视图">
        {(['trace', 'tools'] as const).map((tab) => (
          <button type="button" key={tab} aria-pressed={view === tab} onClick={() => setView(tab)}>
            {tab === 'trace' ? '执行轨迹' : '可用工具'}
          </button>
        ))}
      </fieldset>
      {view === 'trace' ? (
        <RunTimeline run={run} />
      ) : (
        <section aria-label="可用工具" className="ha-tools">
          {tools.map((tool) => (
            <Card key={tool.name}>
              <div>
                <Code2 size={15} />
                <code>{tool.name}</code>
              </div>
              <p>{tool.description}</p>
            </Card>
          ))}
        </section>
      )}
    </div>
  )
}
