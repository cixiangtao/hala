import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, Cpu, ExternalLink, Settings } from 'lucide-react'
import type { ModelSettingsUpdate } from '@hala/protocol'
import { Field, FieldDescription, FieldGroup, FieldLabel } from './components/field.js'
import { Alert } from './layout.js'
import { Button, Dialog, Input } from './primitives.js'

/** A service listed in Settings. The host owns transport and credential storage. */
export interface ModelConnection {
  id: string
  name: string
  keyUrl?: string
  load: (signal: AbortSignal) => Promise<{ hasApiKey: boolean }>
  save: (draft: ModelSettingsUpdate, signal: AbortSignal) => Promise<void>
  test: (draft: ModelSettingsUpdate, signal: AbortSignal) => Promise<void>
}

/** Opens workspace settings. A caller may deep-link to a connection in the list. */
export function SettingsDialog({
  open,
  onOpenChange,
  connections,
  initialConnection,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  connections: readonly ModelConnection[]
  initialConnection?: string
}) {
  return (
    <Dialog
      title="设置"
      className="ha-settings-dialog"
      open={open}
      onOpenChange={onOpenChange}
      trigger={
        <Button className="ha-settings-trigger" variant="ghost" aria-label="设置">
          <Settings data-icon="inline-start" />
          <span>设置</span>
        </Button>
      }
    >
      {open && (
        <section className="ha-settings">
          <div className="ha-settings-section">
            <h3>模型接入</h3>
            <p>连接服务商后，在输入框选择模型。</p>
          </div>
          <ul className="ha-connections" aria-label="模型服务商">
            {connections.map((connection) => (
              <ConnectionRow
                key={connection.id}
                connection={connection}
                initiallyOpen={connection.id === initialConnection}
              />
            ))}
          </ul>
        </section>
      )}
    </Dialog>
  )
}

type ConnectionState =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; hasApiKey: boolean }

function errorMessage(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError)
    ? error.message
    : '暂时无法连接 Hala 服务，请重试。'
}

function ConnectionRow({
  connection: { name, keyUrl, load, save, test },
  initiallyOpen,
}: {
  connection: ModelConnection
  initiallyOpen: boolean
}) {
  const [expanded, setExpanded] = useState(initiallyOpen)
  const [state, setState] = useState<ConnectionState>({ kind: 'loading' })
  const [attempt, retry] = useState(0)
  const [busy, setBusy] = useState<'test' | 'save'>()
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>()
  const [saved, setSaved] = useState(false)
  const [apiKey, setApiKey] = useState('')
  const lifecycle = useRef<AbortController | null>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const id = useId()
  const contentId = id + '-connection'
  const keyId = id + '-key'
  const keyHint = id + '-key-hint'

  useEffect(() => {
    const controller = new AbortController()
    lifecycle.current = controller
    void load(controller.signal).then(
      ({ hasApiKey }) => {
        if (!controller.signal.aborted) setState({ kind: 'ready', hasApiKey })
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setState({ kind: 'failed', message: errorMessage(error) })
      },
    )
    return () => controller.abort()
  }, [load, attempt])

  useEffect(() => {
    if (saved) toggle.current?.focus()
  }, [saved])

  const hasApiKey = state.kind === 'ready' && state.hasApiKey
  const status =
    state.kind === 'loading'
      ? '读取中…'
      : state.kind === 'failed'
        ? '读取失败'
        : hasApiKey
          ? '已配置'
          : '未配置'
  const action = expanded ? '收起' : hasApiKey ? '管理' : '配置'
  const canSave = Boolean(apiKey.trim())

  function toggleConnection() {
    setExpanded(!expanded)
    setNotice(undefined)
    setSaved(false)
    if (expanded) setApiKey('')
  }

  async function submit(action: 'test' | 'save') {
    const signal = lifecycle.current?.signal
    if (!signal || signal.aborted || busy) return
    setBusy(action)
    setNotice(undefined)
    try {
      if (action === 'test') {
        await test({ apiKey }, signal)
        if (!signal.aborted) setNotice({ ok: true, text: '连接成功，可以读取模型列表。' })
      } else {
        await save({ apiKey }, signal)
        if (!signal.aborted) {
          setState({ kind: 'ready', hasApiKey: true })
          setExpanded(false)
          setApiKey('')
          setSaved(true)
        }
      }
    } catch (error) {
      if (!signal.aborted) setNotice({ ok: false, text: errorMessage(error) })
    } finally {
      if (!signal.aborted) setBusy(undefined)
    }
  }

  return (
    <li className="ha-connection">
      <div className="ha-connection-row">
        <div className="ha-connection-symbol">
          <Cpu size={18} aria-hidden="true" />
        </div>
        <div className="ha-connection-info">
          <strong>{name}</strong>
          <span className="ha-connection-status" data-configured={hasApiKey}>
            {status}
          </span>
        </div>
        <Button
          ref={toggle}
          className="ha-connection-toggle"
          variant="ghost"
          disabled={Boolean(busy)}
          aria-label={action + ' ' + name}
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={toggleConnection}
        >
          {action} <ChevronDown data-icon="inline-end" aria-hidden="true" />
        </Button>
      </div>
      {saved && <output className="ha-settings-success ha-connection-feedback">{name} 连接已保存。</output>}
      <div id={contentId} className="ha-connection-content" hidden={!expanded}>
        {expanded && state.kind === 'loading' && <output>正在读取连接配置…</output>}
        {expanded && state.kind === 'failed' && (
          <div className="ha-connection-form">
            <Alert>{state.message}</Alert>
            <Button
              variant="outline"
              onClick={() => {
                setState({ kind: 'loading' })
                retry(attempt + 1)
              }}
            >
              重新读取
            </Button>
          </div>
        )}
        {expanded && state.kind === 'ready' && (
          <form
            className="ha-connection-form"
            aria-busy={Boolean(busy)}
            onSubmit={(event) => {
              event.preventDefault()
              if (canSave) void submit('save')
            }}
          >
            <FieldGroup>
              <Field className="ha-settings-field" data-disabled={Boolean(busy)}>
                <FieldLabel htmlFor={keyId}>API Key</FieldLabel>
                <Input
                  id={keyId}
                  type="password"
                  value={apiKey}
                  placeholder={hasApiKey ? '已保存，留空沿用' : '输入 ' + name + ' API Key'}
                  autoComplete="off"
                  spellCheck={false}
                  aria-describedby={keyHint}
                  maxLength={4096}
                  disabled={Boolean(busy)}
                  onChange={(event) => {
                    setApiKey(event.target.value)
                    setNotice(undefined)
                  }}
                />
                <div className="ha-connection-help">
                  <FieldDescription className="ha-settings-hint" id={keyHint}>
                    密钥保存在本机。
                  </FieldDescription>
                  {keyUrl && (
                    <a className="ha-settings-link" href={keyUrl} target="_blank" rel="noreferrer">
                      获取 API Key <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  )}
                </div>
              </Field>
            </FieldGroup>
            {notice &&
              (notice.ok ? (
                <output className="ha-settings-success">{notice.text}</output>
              ) : (
                <Alert>{notice.text}</Alert>
              ))}
            <div className="ha-settings-actions">
              <Button
                variant="outline"
                disabled={(!hasApiKey && !canSave) || Boolean(busy)}
                onClick={() => void submit('test')}
              >
                {busy === 'test' ? '正在测试…' : '测试连接'}
              </Button>
              <Button type="submit" disabled={!canSave || Boolean(busy)}>
                {busy === 'save' ? '正在保存…' : '保存连接'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </li>
  )
}
