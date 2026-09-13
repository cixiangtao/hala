import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Change, RuntimeInfo, Session, SessionSummary } from '@hala/protocol'
import {
  ThemeScope,
  Navigation,
  SessionList,
  SplitLayout,
  Composer,
  MessageList,
  ConversationStart,
  Inspector,
  Alert,
} from '@hala/ui'
import '@hala/ui/styles.css'
import { api, applyChange } from './api'

const message = (e: unknown) => (e instanceof Error ? e.message : '服务连接失败')
function App() {
  const [info, setInfo] = useState<RuntimeInfo>()
  const [items, setItems] = useState<SessionSummary[]>([])
  const [id, setId] = useState(() => new URL(location.href).searchParams.get('session'))
  const [session, setSession] = useState<Session>()
  const [draft, setDraft] = useState(''),
    [selected, select] = useState<string>()
  const [navOpen, setNav] = useState(false),
    [detailOpen, setDetail] = useState(false)
  const [error, setError] = useState(''),
    [streamError, setStreamError] = useState(false),
    [sending, setSending] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const value = localStorage.getItem('hala.theme')
    return value === 'dark' || (value !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)
      ? 'dark'
      : 'light'
  })
  const activeId = useRef(id),
    inFlight = useRef(false)
  function navigate(to: string | null, push = true) {
    activeId.current = to
    setId(to)
    setSession(undefined)
    select(undefined)
    setDraft('')
    setError('')
    setStreamError(false)
    setNav(false)
    setDetail(false)
    if (push) history.pushState(null, '', to ? '?session=' + to : location.pathname)
  }
  useEffect(() => {
    void Promise.all([api<RuntimeInfo>('config'), api<SessionSummary[]>('sessions')])
      .then(([data, list]) => {
        setInfo(data)
        setItems(list)
      })
      .catch((e) => setError(message(e)))
    const pop = () => navigate(new URL(location.href).searchParams.get('session'), false)
    addEventListener('popstate', pop)
    return () => removeEventListener('popstate', pop)
  }, [])
  useEffect(() => {
    if (!id) return
    let disposed = false
    let stream: EventSource | undefined
    async function open() {
      const shot = await api<Session>('sessions/' + id)
      if (disposed) return
      setSession(shot)
      stream = new EventSource('/api/sessions/' + id + '/events?after=' + shot.cursor)
      stream.onopen = () => setStreamError(false)
      stream.onerror = () => setStreamError(true)
      stream.onmessage = (frame: MessageEvent<string>) => {
        if (disposed) return
        const change = JSON.parse(frame.data) as Change
        setSession((prev) => (prev && prev.id === id ? applyChange(prev, change) : prev))
        if (['started', 'answer', 'error', 'cancelled'].includes(change.event.kind)) void refreshList()
      }
    }
    void open().catch((e) => {
      if (!disposed) setError(message(e))
    })
    return () => {
      disposed = true
      stream?.close()
    }
  }, [id])
  const listVersion = useRef(0)
  async function refreshList() {
    const version = ++listVersion.current
    try {
      const list = await api<SessionSummary[]>('sessions')
      if (version === listVersion.current) setItems(list)
    } catch (e) {
      setError(message(e))
    }
  }
  const running = session?.runs.find((r) => r.status === 'running')
  async function send(text: string) {
    if (inFlight.current || running) return
    inFlight.current = true
    setSending(true)
    setError('')
    const origin = activeId.current
    try {
      const target = origin ?? (await api<{ id: string }>('sessions', {})).id
      if (activeId.current !== origin) return
      const job = await api<{ id: string }>('sessions/' + target + '/runs', { prompt: text })
      if (activeId.current === origin) {
        if (!origin) navigate(target)
        select(job.id)
        setDraft('')
      }
      await refreshList()
    } catch (e) {
      setError(message(e))
    } finally {
      inFlight.current = false
      setSending(false)
    }
  }
  function inspect(run: string) {
    select(run)
    if (matchMedia('(max-width:1099px)').matches) setDetail(true)
  }
  const current = session?.runs.find((r) => r.id === selected) ?? session?.runs.at(-1)
  const profile = info?.profile ?? 'scripted'
  const blocked = !info || sending || Boolean(id && !session)
  const nav = (
    <Navigation
      profile={profile}
      theme={theme}
      onNew={() => navigate(null)}
      onTheme={() => {
        const next = theme === 'light' ? 'dark' : 'light'
        localStorage.setItem('hala.theme', next)
        setTheme(next)
      }}
    >
      <SessionList
        items={items}
        selected={id ?? undefined}
        onSelect={(target) => {
          if (target !== id) navigate(target)
          else setNav(false)
        }}
      />
    </Navigation>
  )
  return (
    <ThemeScope theme={theme}>
      <SplitLayout
        navigation={nav}
        detail={<Inspector key={id ?? 'new'} run={current} tools={info?.tools ?? []} />}
        workspace={info?.workspace ?? '…'}
        title={session?.runs[0]?.prompt ?? (id ? '会话' : '新会话')}
        navOpen={navOpen}
        onNavChange={setNav}
        detailOpen={detailOpen}
        onDetailChange={setDetail}
      >
        {(error || streamError) && <Alert>{error || '实时连接中断，正在恢复…'}</Alert>}
        <div className="ha-content">
          {session?.runs.length ? (
            <MessageList runs={session.runs} selected={current?.id} onInspect={inspect} />
          ) : (
            <ConversationStart
              workspace={info?.workspace ?? '工作区'}
              disabled={blocked}
              onSend={(text) => void send(text)}
            />
          )}
        </div>
        <Composer
          value={draft}
          onChange={setDraft}
          disabled={blocked}
          profile={profile}
          running={!!running}
          onSend={(text) => void send(text)}
          onCancel={() => {
            if (running)
              void api('sessions/' + id + '/runs/' + running.id + '/cancel', {}).catch((e) =>
                setError(message(e)),
              )
          }}
        />
      </SplitLayout>
    </ThemeScope>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
