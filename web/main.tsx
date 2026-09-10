import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import type { Profile, Run, Session } from '../src/contracts.ts'
import './style.css'

interface Config {
  profile: Profile
  model?: string
}

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(
    '/api/' + path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
  )
  const data = await response.json()
  if (!response.ok) throw new Error(data.error ?? '请求失败')
  return data
}
const errorText = (error: unknown) => (error instanceof Error ? error.message : '无法连接本地服务')
const profileName = (profile: Profile) => (profile === 'scripted' ? '固定测试循环' : '模型驱动循环')
const statusName: Record<Run['status'], string> = {
  running: '执行中',
  answer: '已完成',
  error: '失败',
  cancelled: '已停止',
}
const samples = ['这个项目怎么启动？', '列出示例目录', '读取不存在的文件']

function Trace({ run }: { run?: Run }) {
  const calls = run?.events.flatMap((event) => (event.kind === 'request' ? event.calls : [])) ?? []
  return (
    <aside class="trace panel">
      <div class="heading">
        <h2>执行轨迹</h2>
        {run && <span class="counter">{calls.length} 次工具调用</span>}
      </div>
      {!run ? (
        <div class="trace-empty">
          <div class="empty-glyph" aria-hidden="true">
            ⤷
          </div>
          <h3>等待任务</h3>
          <p>运行后可查看每一步的工具参数和返回值。</p>
        </div>
      ) : (
        <div class="trail">
          <p class="trace-meta">
            {profileName(run.profile)} · {statusName[run.status]}
          </p>
          <ol>
            {run.events.map((event, index) => {
              if (event.kind === 'result') return null
              if (event.kind === 'request')
                return event.calls.map((call) => {
                  const result = run.events.find((event) => event.kind === 'result' && event.id === call.id)
                  return (
                    <li key={call.id}>
                      <details open>
                        <summary>
                          <code>{call.name}</code>
                          <small>{result?.kind === 'result' ? (result.failed ? '失败' : '完成') : '待返回'}</small>
                        </summary>
                        <div class="payload">
                          <strong>参数</strong>
                          <pre>{call.args}</pre>
                          {result?.kind === 'result' && (
                            <>
                              <strong>返回值</strong>
                              <pre>{result.text}</pre>
                            </>
                          )}
                        </div>
                      </details>
                    </li>
                  )
                })
              return (
                <li key={index} class="checkpoint">
                  {event.kind === 'answer' ? '返回最终回答' : event.text}
                </li>
              )
            })}
          </ol>
        </div>
      )}
    </aside>
  )
}

function App() {
  const [config, setConfig] = useState<Config>()
  const [session, setSession] = useState<Session>()
  const [prompt, setPrompt] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [selected, setSelected] = useState<string>()
  const id = session?.id
  const active = session?.runs.some((run) => run.status === 'running')
  const busy = pending || active
  useEffect(() => {
    async function boot() {
      setConfig(await api<Config>('config'))
      const fromUrl = new URL(location.href).searchParams.get('session')
      const current = fromUrl ?? (await api<{ id: string }>('sessions', {})).id
      const snapshot = await api<Session>('sessions/' + current)
      history.replaceState(null, '', '?session=' + current)
      setSession(snapshot)
    }
    boot().catch((e) => setError(errorText(e)))
  }, [])
  useEffect(() => {
    if (!id) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      try {
        const next = await api<Session>('sessions/' + id)
        if (!stopped) {
          setSession(next)
          setError('')
        }
      } catch (e) {
        if (!stopped) setError(errorText(e))
      }
      if (!stopped && active) timer = setTimeout(poll, 250)
    }
    if (active) timer = setTimeout(poll, 150)
    function focus() {
      if (!active) void poll()
    }
    window.addEventListener('focus', focus)
    return () => {
      stopped = true
      clearTimeout(timer)
      window.removeEventListener('focus', focus)
    }
  }, [id, active])

  async function submit(text: string) {
    if (!session || busy || !text.trim()) return
    setPending(true)
    setError('')
    try {
      const job = await api<{ id: string }>('sessions/' + session.id + '/runs', { prompt: text.trim() })
      setPrompt('')
      setSelected(job.id)
      setSession(await api<Session>('sessions/' + session.id))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setPending(false)
    }
  }
  async function cancel() {
    const running = session?.runs.find((run) => run.status === 'running')
    if (!running || !id) return
    try {
      await api('sessions/' + id + '/runs/' + running.id + '/cancel', {})
    } catch (e) {
      setError(errorText(e))
    }
  }
  const run = session?.runs.find((item) => item.id === selected) ?? session?.runs.at(-1)
  return (
    <>
      <header>
        <div class="brand">
          <span class="mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <b>Agent Lab</b>
        </div>
        <span class="workspace">本地工作区</span>
      </header>
      <main>
        <div class="title-row">
          <div>
            <h1>运行工作台</h1>
            <p>
              {config ? profileName(config.profile) : '连接服务中'}
              {config?.model ? ' · ' + config.model : ''} <span> / </span> Field Notes
            </p>
          </div>
          <a class="new" href="/">
            ＋ 新建会话
          </a>
        </div>
        {error && (
          <div class="error" role="alert">
            {error}
          </div>
        )}
        <div class="grid">
          <section class="chat panel">
            <div class="heading">
              <h2>测试会话</h2>
              <span class="counter">{session?.runs.length ?? 0} 轮</span>
            </div>
            <div class="conversation" aria-live="polite">
              {!session?.runs.length && (
                <div class="welcome">
                  <div class="prompt-icon" aria-hidden="true">
                    ›_
                  </div>
                  <h3>从一次文件读取开始</h3>
                  <p>向示例项目提问，在执行轨迹里查看工具调用。</p>
                  <div class="examples">
                    {samples.map((text) => (
                      <button key={text} disabled={!id || busy} onClick={() => void submit(text)}>
                        {text}
                        <span aria-hidden="true">↗</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {session?.runs.map((item) => {
                const last = item.events.at(-1)
                const reply =
                  last && (last.kind === 'answer' || last.kind === 'error' || last.kind === 'cancelled')
                    ? last.text
                    : '正在执行…'
                return (
                  <article key={item.id}>
                    <div class="label">你的任务</div>
                    <h3>{item.prompt}</h3>
                    <div class="label reply">{statusName[item.status]}</div>
                    <p>{reply}</p>
                    <button class="select" aria-pressed={item.id === run?.id} onClick={() => setSelected(item.id)}>
                      {item.id === run?.id ? '当前轨迹' : '查看轨迹'}
                    </button>
                  </article>
                )
              })}
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                void submit(prompt)
              }}
            >
              <textarea
                aria-label="任务内容"
                placeholder="输入任务…"
                maxLength={8000}
                value={prompt}
                onInput={(e) => setPrompt(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
                    e.preventDefault()
                    void submit(prompt)
                  }
                }}
              />
              <div class="form-footer">
                <small>Enter 运行 · Shift + Enter 换行</small>
                {active ? (
                  <button type="button" onClick={() => void cancel()}>
                    停止运行
                  </button>
                ) : (
                  <button class="primary" disabled={!id || busy || !prompt.trim()}>
                    运行任务 ↑
                  </button>
                )}
              </div>
            </form>
          </section>
          <Trace run={run} />
        </div>
      </main>
    </>
  )
}
render(<App />, document.getElementById('app')!)
