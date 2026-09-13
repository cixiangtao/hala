import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from 'cn'
import { Markdown } from './markdown.js'
import {
  ArrowUp,
  Square,
  Route,
  FileText,
  FolderOpen,
  Search,
  ArrowUpRight,
  MessageSquare,
  Plus,
  PanelLeftOpen,
  Activity,
  Folder,
  ChevronRight,
  Sun,
  Moon,
  Terminal,
  AlertCircle,
} from 'lucide-react'
import type { Profile, Run, SessionSummary } from '@hala/protocol'
import { BrandMark, Button, IconButton, Input, Textarea, Dialog, Tooltip } from './primitives.js'

export const statusText: Record<Run['status'], string> = {
  running: '运行中',
  answer: '已完成',
  error: '失败',
  cancelled: '已停止',
}
export const profileText = (value: Profile) => (value === 'scripted' ? '固定测试循环' : '模型驱动循环')

export function Composer({
  value,
  onChange,
  onSend,
  onCancel,
  running = false,
  disabled = false,
  profile = 'scripted',
}: {
  value: string
  onChange: (text: string) => void
  onSend: (text: string) => void
  onCancel?: () => void
  running?: boolean
  disabled?: boolean
  profile?: Profile
}) {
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
        placeholder="输入任务，或对上一轮继续提问…"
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
        <span>
          <Terminal size={14} />
          {profileText(profile)}
        </span>
        <div>
          <small>Enter 发送</small>
          {running ? (
            <IconButton label="停止运行" variant="primary" onClick={onCancel}>
              <Square size={14} />
            </IconButton>
          ) : (
            <IconButton label="发送任务" variant="primary" type="submit" disabled={disabled || !value.trim()}>
              <ArrowUp size={18} />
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
        const reply =
          end && (end.kind === 'answer' || end.kind === 'error' || end.kind === 'cancelled')
            ? end.text
            : '正在处理任务…'
        return (
          <article key={run.id}>
            <div className="ha-question">
              <span>你</span>
              <p>{run.prompt}</p>
            </div>
            <div className="ha-answer-label">
              <BrandMark size={23} />
              <b>Hala</b>
              <small>{profileText(run.profile)}</small>
            </div>
            {run.status === 'answer' ? (
              <Markdown className="ha-answer">{reply}</Markdown>
            ) : (
              <p className={cn('ha-answer', run.status === 'error' && 'ha-failure')}>{reply}</p>
            )}
            <Button
              className="ha-inspect"
              variant="ghost"
              aria-pressed={selected === run.id}
              onClick={() => onInspect(run.id)}
            >
              <Route size={14} />
              查看本轮轨迹
            </Button>
          </article>
        )
      })}
      <div ref={bottom} />
    </div>
  )
}
const samples = [
  { icon: FileText, title: '查看启动方式', detail: '这个项目怎么启动？' },
  { icon: FolderOpen, title: '浏览目录', detail: '列出工作区目录' },
  { icon: Search, title: '搜索文本', detail: '搜索 README' },
]
export function ConversationStart({
  workspace,
  disabled,
  onSend,
}: {
  workspace: string
  disabled?: boolean
  onSend: (prompt: string) => void
}) {
  return (
    <div className="ha-welcome">
      <BrandMark size={72} />
      <h1>从一个任务开始</h1>
      <p>
        向 <strong>{workspace}</strong> 提问，跟随 Hala 查看每一步工具调用。
      </p>
      <div className="ha-examples">
        {samples.map(({ icon: Icon, title, detail }) => (
          <Button disabled={disabled} key={title} onClick={() => onSend(detail)}>
            <Icon size={16} />
            {title}
            <ArrowUpRight size={13} />
          </Button>
        ))}
      </div>
    </div>
  )
}
export function SessionList({
  items,
  selected,
  onSelect,
}: {
  items: SessionSummary[]
  selected?: string
  onSelect: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const filtered = items.filter((item) => item.title.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <div className="ha-session-list">
      <div className="ha-search">
        <Search size={15} />
        <Input
          aria-label="搜索会话"
          placeholder="搜索会话"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <h2>
        会话记录 <span>{items.length}</span>
      </h2>
      <nav aria-label="会话记录">
        {filtered.map((item) => (
          <button
            type="button"
            key={item.id}
            aria-current={selected === item.id ? 'page' : undefined}
            className={cn('ha-session', selected === item.id && 'ha-session-active')}
            onClick={() => onSelect(item.id)}
          >
            <MessageSquare size={15} />
            <span>{item.title}</span>
            {item.status === 'running' && <i className="ha-dot" />}
          </button>
        ))}
        {!filtered.length && (
          <p className="ha-muted">{query ? '没有匹配的会话' : '发送任务后，会话将保存在这里。'}</p>
        )}
      </nav>
    </div>
  )
}
export function Navigation({
  children,
  onNew,
  theme,
  onTheme,
  profile,
}: {
  children: ReactNode
  onNew: () => void
  theme: 'light' | 'dark'
  onTheme: () => void
  profile: Profile
}) {
  return (
    <div className="ha-nav">
      <div className="ha-brand">
        <BrandMark size={35} />
        <b>Hala</b>
      </div>
      <Button className="ha-new" onClick={onNew}>
        <Plus size={17} />
        新建会话
      </Button>
      {children}
      <div className="ha-nav-foot">
        <div>
          <i className="ha-dot" />
          <span>{profileText(profile)}</span>
        </div>
        <Tooltip label={theme === 'light' ? '切换深色主题' : '切换浅色主题'}>
          <IconButton variant="ghost" label="切换主题" onClick={onTheme}>
            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          </IconButton>
        </Tooltip>
      </div>
    </div>
  )
}
export function Alert({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="ha-alert">
      <AlertCircle size={15} />
      {children}
    </div>
  )
}
export function SplitLayout({
  navigation,
  detail,
  children,
  workspace,
  title,
  detailOpen,
  onDetailChange,
  navOpen,
  onNavChange,
}: {
  navigation: ReactNode
  detail: ReactNode
  children: ReactNode
  workspace: string
  title: string
  detailOpen: boolean
  onDetailChange: (open: boolean) => void
  navOpen: boolean
  onNavChange: (open: boolean) => void
}) {
  return (
    <div className="ha-layout">
      <aside className="ha-desktop-nav">{navigation}</aside>
      <header className="ha-bar">
        <div>
          <span className="ha-mobile-nav">
            <Dialog
              title="会话导航"
              side="left"
              open={navOpen}
              onOpenChange={onNavChange}
              trigger={
                <IconButton label="打开会话导航" variant="ghost">
                  <PanelLeftOpen size={18} />
                </IconButton>
              }
            >
              {navigation}
            </Dialog>
          </span>
          <Folder size={15} />
          <span>工作区</span>
          <ChevronRight size={13} />
          <strong>{workspace}</strong>
        </div>
        <span className="ha-local">
          <i className="ha-dot" />
          本地工作台
        </span>
        <span className="ha-mobile-trace">
          <Dialog
            title="运行详情"
            side="right"
            open={detailOpen}
            onOpenChange={onDetailChange}
            trigger={
              <IconButton label="打开执行轨迹" variant="ghost">
                <Activity size={18} />
              </IconButton>
            }
          >
            {detail}
          </Dialog>
        </span>
      </header>
      <main className="ha-main">
        <header className="ha-chat-head">
          <MessageSquare size={16} />
          <h2>{title}</h2>
        </header>
        {children}
      </main>
      <aside aria-label="运行详情" className="ha-desktop-trace">
        {detail}
      </aside>
    </div>
  )
}
