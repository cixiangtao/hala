import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type {
  Change,
  ModelSettings,
  ModelSettingsUpdate,
  ReasoningEffort,
  RuntimeInfo,
  RunRequest,
  Session,
  SessionSummary,
} from '@hala/protocol'
import { isReasoningEffort } from '@hala/protocol'
import {
  ThemeScope,
  Navigation,
  SessionList,
  SplitLayout,
  Composer,
  MessageList,
  ConversationPane,
  ConversationStart,
  PromptSuggestions,
  Inspector,
  ModelPicker,
  SettingsDialog,
  type InspectorView,
  Alert,
} from '@hala/ui'
import '@hala/ui/styles.css'
import { api, applyChange } from './api'
import { openAIModels } from './model-catalog'

const message = (e: unknown) => (e instanceof Error ? e.message : '服务连接失败')
const effortPreferenceKey = 'hala.reasoningEfforts'

function readEffortPreferences() {
  const preferences: Partial<Record<string, ReasoningEffort>> = {}
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(effortPreferenceKey) ?? '{}')
    if (!saved || typeof saved !== 'object') return preferences
    for (const { id, reasoningEfforts } of openAIModels) {
      const value = (saved as Record<string, unknown>)[id]
      if (isReasoningEffort(value) && reasoningEfforts.includes(value)) preferences[id] = value
    }
  } catch {
    // A missing or invalid preference uses the provider default.
  }
  return preferences
}

async function testModelSettings(draft: ModelSettingsUpdate, signal: AbortSignal) {
  await api('model-settings/test', draft, signal)
}

function App() {
  const [info, setInfo] = useState<RuntimeInfo>()
  const [settings, setSettings] = useState<'connections' | 'openai' | null>(null)
  const loadModelSettings = useCallback(async (signal: AbortSignal) => {
    const saved = await api<ModelSettings>('model-settings', undefined, signal)
    if (!signal.aborted) {
      setInfo((current) => (current ? { ...current, modelSettings: saved } : current))
    }
    return saved
  }, [])
  const [modelPreference, setModelPreference] = useState(() => localStorage.getItem('hala.model'))
  const [effortPreferences, setEffortPreferences] = useState(readEffortPreferences)
  const modelsConfigured = info?.modelSettings?.hasApiKey === true
  const model = modelsConfigured ? (modelPreference ?? info?.model) || null : null
  const preset = openAIModels.find(({ id }) => id === model)
  const reasoningEffort = preset ? effortPreferences[preset.id] : undefined
  const [items, setItems] = useState<SessionSummary[]>([])
  const [id, setId] = useState(() => new URL(location.href).searchParams.get('session'))
  const [session, setSession] = useState<Session>()
  const [draft, setDraft] = useState(''),
    [selected, select] = useState<string>()
  const [navOpen, setNav] = useState(false),
    [detailOpen, setDetail] = useState(false)
  const [detailView, setDetailView] = useState<InspectorView>('trace')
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
    setDetailView('trace')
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
      const request: RunRequest = { prompt: text, model, reasoningEffort }
      const job = await api<{ id: string }>('sessions/' + target + '/runs', request)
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
    setDetail(!detailOpen || current?.id !== run || detailView !== 'trace')
    select(run)
    setDetailView('trace')
  }
  const current = session?.runs.find((r) => r.id === selected) ?? session?.runs.at(-1)
  const blocked = !info || sending || Boolean(id && !session)
  const empty = !id || session?.runs.length === 0
  const nav = (
    <Navigation
      theme={theme}
      workspace={info?.workspace}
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
        actions={
          <SettingsDialog
            open={settings !== null}
            onOpenChange={(open) => setSettings(open ? 'connections' : null)}
            initialConnection={settings === 'openai' ? 'openai' : undefined}
            connections={[
              {
                id: 'openai',
                name: 'OpenAI',
                keyUrl: 'https://platform.openai.com/api-keys',
                load: loadModelSettings,
                test: testModelSettings,
                save: async (draft, signal) => {
                  const updated = await api<RuntimeInfo>('model-settings', draft, signal)
                  if (!signal.aborted) setInfo(updated)
                },
              },
            ]}
          />
        }
        detail={
          <Inspector run={current} tools={info?.tools ?? []} view={detailView} onViewChange={setDetailView} />
        }
        workspace={info?.workspace}
        title={session?.runs[0]?.prompt ?? (empty ? '新会话' : '会话')}
        navOpen={navOpen}
        onNavChange={setNav}
        detailOpen={detailOpen}
        onDetailChange={setDetail}
      >
        {(error || streamError) && <Alert>{error || '实时连接中断，正在恢复…'}</Alert>}
        <ConversationPane
          intro={empty ? <ConversationStart workspace={info?.workspace} /> : undefined}
          suggestions={
            empty ? <PromptSuggestions disabled={blocked} onSend={(text) => void send(text)} /> : undefined
          }
          composer={
            <Composer
              value={draft}
              onChange={setDraft}
              disabled={blocked}
              leadingControl={
                <ModelPicker
                  value={model}
                  configured={modelsConfigured}
                  models={openAIModels}
                  onConfigure={() => setSettings('openai')}
                  reasoningEffort={reasoningEffort}
                  onReasoningEffortChange={(value) => {
                    if (!preset) return
                    const next = { ...effortPreferences, [preset.id]: value }
                    localStorage.setItem(effortPreferenceKey, JSON.stringify(next))
                    setEffortPreferences(next)
                  }}
                  onChange={(next) => {
                    const preference = next ?? ''
                    localStorage.setItem('hala.model', preference)
                    setModelPreference(preference)
                  }}
                />
              }
              running={!!running}
              onSend={(text) => void send(text)}
              onCancel={() => {
                if (running)
                  void api('sessions/' + id + '/runs/' + running.id + '/cancel', {}).catch((e) =>
                    setError(message(e)),
                  )
              }}
            />
          }
        >
          {session?.runs.length ? (
            <MessageList
              runs={session.runs}
              selected={detailOpen && detailView === 'trace' ? current?.id : undefined}
              onInspect={inspect}
            />
          ) : !empty && !error ? (
            <output className="ha-conversation-state">正在读取会话…</output>
          ) : null}
        </ConversationPane>
      </SplitLayout>
    </ThemeScope>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
