import { useEffect, useRef, type ReactNode } from 'react'
import { cn } from 'cn'
import { ArrowUp, ChevronRight, FileText, FolderOpen, Route, Search, Square, Terminal } from 'lucide-react'
import type { Profile, Run } from '@hala/protocol'
import { Markdown } from './markdown.js'
import { BrandMark, Button, IconButton, Textarea } from './primitives.js'

export const statusText: Record<Run['status'], string> = {
  running: '运行中',
  answer: '已完成',
  error: '失败',
  cancelled: '已停止',
}
export const profileText = (value: Profile) => (value === 'scripted' ? '本地测试模式' : '模型模式')

export function ConversationPane({
  children,
  composer,
  intro,
  suggestions,
}: {
  children?: ReactNode
  composer: ReactNode
  intro?: ReactNode
  suggestions?: ReactNode
}) {
  return (
    <div className="ha-conversation" data-empty={intro ? true : undefined}>
      <div className="ha-content" hidden={!!intro}>
        {children}
      </div>
      <div className="ha-compose-region">
        {intro}
        {composer}
        {suggestions}
      </div>
    </div>
  )
}

export function Composer({
  value,
  onChange,
  onSend,
  onCancel,
  running = false,
  disabled = false,
  profile,
  model,
  leadingControl,
}: {
  value: string
  onChange: (text: string) => void
  onSend: (text: string) => void
  onCancel?: () => void
  running?: boolean
  disabled?: boolean
  profile?: Profile
  model?: string
  leadingControl?: ReactNode
}) {
  const mode = model || (profile ? profileText(profile) : undefined)
  const send = () => {
    if (!running && !disabled && value.trim()) onSend(value.trim())
  }
  return (
    <form
      className="ha-composer"
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
    >
      <Textarea
        aria-label="任务内容"
        value={value}
        placeholder="描述一个任务，或继续追问…"
        maxLength={8000}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
            e.preventDefault()
            send()
          }
        }}
      />
      <div className="ha-composer-foot">
        {leadingControl ??
          (mode && (
            <span className="ha-mode" title={mode}>
              <Terminal size={15} />
              <span>{mode}</span>
            </span>
          ))}
        <div className="ha-composer-actions">
          {!running && (
            <small>
              <kbd>Enter</kbd> 发送
            </small>
          )}
          {running ? (
            <IconButton label="停止运行" variant="primary" onClick={onCancel}>
              <Square size={14} fill="currentColor" />
            </IconButton>
          ) : (
            <IconButton label="发送任务" variant="primary" type="submit" disabled={disabled || !value.trim()}>
              <ArrowUp size={19} />
            </IconButton>
          )}
        </div>
      </div>
    </form>
  )
}

export function MessageList({
  runs,
  selected,
  onInspect,
}: {
  runs: Run[]
  selected?: string
  onInspect: (id: string) => void
}) {
  const bottom = useRef<HTMLDivElement>(null)
  const last = runs.at(-1)
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'nearest' })
  }, [last?.id, last?.status])
  return (
    <div className="ha-messages">
      {runs.map((run) => {
        const end = run.events.at(-1)
        const complete = end && (end.kind === 'answer' || end.kind === 'error' || end.kind === 'cancelled')
        const reply = complete ? end.text : '正在处理任务…'
        const count = run.events.reduce(
          (sum, event) => sum + (event.kind === 'request' ? event.calls.length : 0),
          0,
        )
        return (
          <article key={run.id}>
            <div className="ha-question">
              <p>{run.prompt}</p>
            </div>
            <div className="ha-answer-label">
              <BrandMark size={22} />
              <b>Hala</b>
            </div>
            {run.status === 'answer' ? (
              <Markdown className="ha-answer">{reply}</Markdown>
            ) : (
              <p
                role={run.status === 'running' ? 'status' : undefined}
                className={cn('ha-answer', run.status === 'error' && 'ha-failure')}
              >
                {reply}
              </p>
            )}
            <Button
              className="ha-inspect"
              variant="ghost"
              aria-expanded={selected === run.id}
              onClick={() => onInspect(run.id)}
            >
              <Route size={15} />
              {count ? '查看 ' + count + ' 次工具调用' : '查看执行轨迹'}
              <ChevronRight size={13} />
            </Button>
          </article>
        )
      })}
      <div ref={bottom} />
    </div>
  )
}

export function ConversationStart({ workspace }: { workspace?: string }) {
  return (
    <div className="ha-welcome">
      <BrandMark size={48} />
      <h1>今天想做什么？</h1>
      {workspace && (
        <p>
          在 <strong>{workspace}</strong> 工作区开始一个任务。
        </p>
      )}
    </div>
  )
}

const examples = [
  { icon: FileText, title: '查看启动方式', prompt: '这个项目怎么启动？' },
  { icon: FolderOpen, title: '浏览目录', prompt: '列出工作区目录' },
  { icon: Search, title: '搜索文本', prompt: '搜索 README' },
]
export function PromptSuggestions({
  disabled,
  onSend,
}: {
  disabled?: boolean
  onSend: (prompt: string) => void
}) {
  return (
    <fieldset className="ha-examples" aria-label="示例任务">
      {examples.map(({ icon: Icon, title, prompt }) => (
        <Button variant="ghost" disabled={disabled} key={title} onClick={() => onSend(prompt)}>
          <Icon size={16} />
          {title}
        </Button>
      ))}
    </fieldset>
  )
}
