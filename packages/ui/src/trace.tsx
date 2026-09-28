import { cn } from 'cn'
import { ChevronDown, Check, Code2, ListTree, Terminal, CircleAlert } from 'lucide-react'
import type { Run, ToolRequest } from '@hala/protocol'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './components/collapsible.js'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/tabs.js'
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
    <Collapsible className="ha-tool">
      <CollapsibleTrigger className="ha-tool-trigger">
        <Terminal size={14} />
        <code title={call.name}>{call.name}</code>
        <span className={cn(failed && 'ha-failure')}>
          {failed ? '失败' : result === undefined ? '运行中' : '完成'}
        </span>
        <ChevronDown size={14} />
      </CollapsibleTrigger>
      <CollapsibleContent className="ha-tool-body">
        <b>参数</b>
        <pre>{args}</pre>
        <b>返回值</b>
        <pre>{result ?? '等待返回…'}</pre>
      </CollapsibleContent>
    </Collapsible>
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
      <div className="ha-trace-status" data-status={run.status}>
        <i className="ha-dot" />
        {statusText[run.status]}
        <span>{run.events.filter((e) => e.kind === 'step').length} 个步骤</span>
      </div>
      <ol>
        {run.events.map((e, i) => {
          if (e.kind === 'result' || e.kind === 'brief') return null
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
export type InspectorView = 'trace' | 'tools'

export function Inspector({
  run,
  tools,
  toolsStatus,
  view,
  onViewChange,
}: {
  run?: Run
  tools: readonly { name: string; description: string }[]
  toolsStatus?: string
  view?: InspectorView
  onViewChange?: (view: InspectorView) => void
}) {
  return (
    <Tabs
      className="ha-inspector"
      defaultValue="trace"
      value={view}
      onValueChange={(nextView) => {
        if (nextView === 'trace' || nextView === 'tools') onViewChange?.(nextView)
      }}
    >
      <TabsList className="ha-tabs" aria-label="运行详情视图" activateOnFocus>
        <TabsTrigger value="trace">执行轨迹</TabsTrigger>
        <TabsTrigger value="tools">可用工具</TabsTrigger>
      </TabsList>
      <TabsContent value="trace">
        <RunTimeline key={run?.id} run={run} />
      </TabsContent>
      <TabsContent value="tools">
        {toolsStatus ? (
          <div className="ha-trace-empty">
            <output>{toolsStatus}</output>
          </div>
        ) : (
          <ul aria-label="可用工具" className="ha-tools">
            {tools.map((tool) => (
              <li key={tool.name}>
                <div>
                  <Code2 size={15} />
                  <code>{tool.name}</code>
                </div>
                <p>{tool.description}</p>
              </li>
            ))}
          </ul>
        )}
      </TabsContent>
    </Tabs>
  )
}
