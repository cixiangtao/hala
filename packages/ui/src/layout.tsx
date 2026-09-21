import { useCallback, useId, useState, useSyncExternalStore, type ReactNode } from 'react'
import {
  AlertCircle,
  ChevronRight,
  Folder,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  Search,
  SquarePen,
  Sun,
} from 'lucide-react'
import type { SessionSummary } from '@hala/protocol'
import { Alert as AlertRoot, AlertDescription } from './components/alert.js'
import { BrandMark, Button, Dialog, IconButton, Input, Tooltip } from './primitives.js'

export function Navigation({
  children,
  onNew,
  theme,
  onTheme,
  workspace,
}: {
  children: ReactNode
  onNew: () => void
  theme: 'light' | 'dark'
  onTheme: () => void
  workspace?: string
}) {
  return (
    <div className="ha-nav">
      <div className="ha-brand">
        <BrandMark size={26} />
        <b>Hala</b>
      </div>
      <div className="ha-nav-body">
        <Button className="ha-new" variant="outline" onClick={onNew}>
          <SquarePen data-icon="inline-start" />
          新建会话
        </Button>
        {workspace && (
          <div className="ha-nav-workspace" title={'工作区 ' + workspace}>
            <Folder size={17} aria-hidden="true" />
            <div>
              <span>工作区</span>
              <strong>{workspace}</strong>
            </div>
          </div>
        )}
        {children}
      </div>
      <div className="ha-nav-foot">
        <Button variant="ghost" onClick={onTheme} aria-label="切换主题">
          {theme === 'light' ? <Moon data-icon="inline-start" /> : <Sun data-icon="inline-start" />}
          {theme === 'light' ? '深色外观' : '浅色外观'}
        </Button>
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
  const filter = query.trim().toLowerCase()
  const filtered = items.filter((item) => item.title.toLowerCase().includes(filter))
  return (
    <div className="ha-session-list">
      <div className="ha-search">
        <Search size={15} />
        <Input
          type="search"
          aria-label="搜索会话"
          placeholder="搜索会话"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <h2>会话记录</h2>
      <nav aria-label="会话记录">
        {filtered.map((item) => (
          <Button
            key={item.id}
            variant="ghost"
            title={item.title}
            aria-current={selected === item.id ? 'page' : undefined}
            className="ha-session"
            onClick={() => onSelect(item.id)}
          >
            <MessageSquare data-icon="inline-start" aria-hidden="true" />
            <span>{item.title}</span>
            {item.status === 'running' && (
              <>
                <i className="ha-dot" aria-hidden="true" />
                <span className="ha-sr-only">运行中</span>
              </>
            )}
          </Button>
        ))}
        {!filtered.length && (
          <p className="ha-muted">{filter ? '没有匹配的会话' : '发起任务后，会话将保存在这里。'}</p>
        )}
      </nav>
    </div>
  )
}

function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (change: () => void) => {
      const media = window.matchMedia(query)
      media.addEventListener('change', change)
      return () => media.removeEventListener('change', change)
    },
    [query],
  )
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  )
}

export function SplitLayout({
  navigation,
  actions,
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
  actions?: ReactNode
  detail: ReactNode
  children: ReactNode
  workspace?: string
  title: string
  detailOpen: boolean
  onDetailChange: (open: boolean) => void
  navOpen: boolean
  onNavChange: (open: boolean) => void
}) {
  const mobile = useMediaQuery('(max-width: 719px)')
  const dockDetails = useMediaQuery('(min-width: 1080px)')
  const [navCollapsed, setNavCollapsed] = useState(false)
  const collapsed = mobile || navCollapsed
  const navLabel = navCollapsed ? '打开会话导航' : '收起会话导航'
  const detailLabel = detailOpen ? '关闭运行详情' : '打开运行详情'
  const detailId = useId()
  const navId = useId()

  return (
    <div className="ha-layout" data-navigation={collapsed ? 'hidden' : undefined}>
      {!mobile && (
        <aside id={navId} className="ha-desktop-nav" aria-label="会话导航" hidden={navCollapsed}>
          {navigation}
        </aside>
      )}
      <header className="ha-bar">
        {mobile ? (
          <Dialog
            title="会话导航"
            side="left"
            open={navOpen}
            onOpenChange={onNavChange}
            trigger={
              <IconButton label="打开会话导航" variant="ghost">
                <PanelLeftOpen size={19} />
              </IconButton>
            }
          >
            {navigation}
          </Dialog>
        ) : (
          <Tooltip label={navLabel}>
            <IconButton
              label={navLabel}
              variant="ghost"
              aria-expanded={!navCollapsed}
              aria-controls={navId}
              onClick={() => setNavCollapsed(!navCollapsed)}
            >
              {navCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </IconButton>
          </Tooltip>
        )}
        <div className="ha-bar-context">
          {collapsed && workspace && (
            <span className="ha-workspace" title={'工作区 ' + workspace}>
              <Folder size={13} aria-hidden="true" />
              <span>{workspace}</span>
              <ChevronRight size={12} aria-hidden="true" />
            </span>
          )}
          <p className="ha-bar-title" title={title}>
            {title}
          </p>
        </div>
        {actions}
        {dockDetails ? (
          <Button
            className="ha-detail-toggle"
            variant="ghost"
            aria-label={detailLabel}
            aria-expanded={detailOpen}
            aria-controls={detailOpen ? detailId : undefined}
            onClick={() => onDetailChange(!detailOpen)}
          >
            <PanelRight data-icon="inline-start" />
            <span>运行详情</span>
          </Button>
        ) : (
          <Dialog
            title="运行详情"
            side="right"
            open={detailOpen}
            onOpenChange={onDetailChange}
            trigger={
              <Button className="ha-detail-toggle" variant="ghost" aria-label="打开运行详情">
                <PanelRight data-icon="inline-start" />
                <span>运行详情</span>
              </Button>
            }
          >
            {detail}
          </Dialog>
        )}
      </header>
      <main className="ha-main">{children}</main>
      {dockDetails && detailOpen && (
        <aside id={detailId} aria-label="运行详情" className="ha-desktop-trace">
          {detail}
        </aside>
      )}
    </div>
  )
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <AlertRoot variant="destructive" className="ha-alert">
      <AlertCircle aria-hidden="true" />
      <AlertDescription>{children}</AlertDescription>
    </AlertRoot>
  )
}
