import { useEffect, useId, useRef, useState } from 'react'
import { Cpu, ExternalLink, Settings2 } from 'lucide-react'
import type { ModelSettings, ModelSettingsUpdate } from '@hala/protocol'
import { Alert } from './layout.js'
import { Button, Dialog, Input } from './primitives.js'

interface ModelSettingsActions {
  load: (signal: AbortSignal) => Promise<ModelSettings>
  save: (draft: ModelSettingsUpdate, signal: AbortSignal) => Promise<void>
  test: (draft: ModelSettingsUpdate, signal: AbortSignal) => Promise<void>
}

/** Opens the OpenAI settings form. The host owns network requests and the key store. */
export function ModelSettingsDialog(actions: ModelSettingsActions) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog
      title="模型设置"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button className="ha-settings-trigger" variant="ghost" aria-label="模型设置">
          <Settings2 size={17} />
          <span>模型设置</span>
        </Button>
      }
    >
      {open && <ModelSettingsForm {...actions} onSaved={() => setOpen(false)} />}
    </Dialog>
  )
}

type FormState =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; saved: ModelSettings }

function errorMessage(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError)
    ? error.message
    : '暂时无法连接 Hala 服务，请重试。'
}

function ModelSettingsForm({ load, save, test, onSaved }: ModelSettingsActions & { onSaved: () => void }) {
  const [state, setState] = useState<FormState>({ kind: 'loading' })
  const [attempt, retry] = useState(0)
  const [busy, setBusy] = useState<'test' | 'save'>()
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>()
  const [apiKey, setApiKey] = useState('')
  const lifecycle = useRef<AbortController | null>(null)
  const id = useId()
  const keyId = id + '-key'
  const keyHint = id + '-key-hint'

  useEffect(() => {
    const controller = new AbortController()
    lifecycle.current = controller
    void load(controller.signal).then(
      (saved) => {
        if (!controller.signal.aborted) setState({ kind: 'ready', saved })
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setState({ kind: 'failed', message: errorMessage(error) })
      },
    )
    return () => controller.abort()
  }, [load, attempt])

  if (state.kind !== 'ready') {
    return (
      <div className="ha-settings">
        {state.kind === 'loading' ? (
          <output>正在读取模型设置…</output>
        ) : (
          <>
            <Alert>{state.message}</Alert>
            <Button
              onClick={() => {
                setState({ kind: 'loading' })
                retry(attempt + 1)
              }}
            >
              重新读取
            </Button>
          </>
        )}
      </div>
    )
  }

  const { hasApiKey } = state.saved
  const canSave = Boolean(apiKey.trim())

  async function submit(action: 'test' | 'save') {
    const signal = lifecycle.current?.signal
    if (!signal || signal.aborted || busy) return
    setBusy(action)
    setNotice(undefined)
    try {
      if (action === 'test') {
        await test({ apiKey }, signal)
        if (!signal.aborted) setNotice({ ok: true, text: '连接成功，可以读取 OpenAI 模型列表。' })
      } else {
        await save({ apiKey }, signal)
        if (!signal.aborted) onSaved()
      }
    } catch (error) {
      if (!signal.aborted) setNotice({ ok: false, text: errorMessage(error) })
    } finally {
      if (!signal.aborted) setBusy(undefined)
    }
  }

  return (
    <form
      className="ha-settings"
      aria-busy={Boolean(busy)}
      onSubmit={(event) => {
        event.preventDefault()
        if (canSave) void submit('save')
      }}
    >
      <div className="ha-settings-provider">
        <Cpu size={19} />
        <strong>OpenAI</strong>
        <span>官方 API</span>
      </div>
      <label className="ha-settings-field" htmlFor={keyId}>
        API Key
        <Input
          id={keyId}
          type="password"
          value={apiKey}
          placeholder={hasApiKey ? '已保存，留空沿用' : '输入 OpenAI API Key'}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={keyHint}
          maxLength={4096}
          disabled={Boolean(busy)}
          onChange={(e) => {
            setApiKey(e.target.value)
            setNotice(undefined)
          }}
        />
      </label>
      <p className="ha-settings-hint" id={keyHint}>
        密钥保存在本机。保存后可在输入框左下角选择模型。
      </p>
      <a
        className="ha-settings-link"
        href="https://platform.openai.com/api-keys"
        target="_blank"
        rel="noreferrer"
      >
        获取 OpenAI API Key <ExternalLink size={12} />
      </a>
      {notice &&
        (notice.ok ? (
          <output className="ha-settings-success">{notice.text}</output>
        ) : (
          <Alert>{notice.text}</Alert>
        ))}
      <div className="ha-settings-actions">
        <Button disabled={(!hasApiKey && !canSave) || Boolean(busy)} onClick={() => void submit('test')}>
          {busy === 'test' ? '正在测试…' : '测试连接'}
        </Button>
        <Button type="submit" variant="primary" disabled={!canSave || Boolean(busy)}>
          {busy === 'save' ? '正在保存…' : '保存设置'}
        </Button>
      </div>
    </form>
  )
}
