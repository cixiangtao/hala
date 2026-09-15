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

type Draft = Required<ModelSettingsUpdate>
type FormState =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; saved: ModelSettings; draft: Draft }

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
  const lifecycle = useRef<AbortController | null>(null)
  const id = useId()
  const modelId = id + '-model'
  const keyId = id + '-key'
  const keyHint = id + '-key-hint'

  useEffect(() => {
    const controller = new AbortController()
    lifecycle.current = controller
    void load(controller.signal).then(
      (saved) => {
        if (!controller.signal.aborted)
          setState({
            kind: 'ready',
            saved,
            draft: { model: saved.model, apiKey: '', enabled: saved.enabled },
          })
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

  const { draft, saved } = state
  const { hasApiKey } = saved
  const canConnect = Boolean(draft.model.trim() && (hasApiKey || draft.apiKey.trim()))
  const changed =
    draft.model.trim() !== saved.model || draft.enabled !== saved.enabled || Boolean(draft.apiKey.trim())
  const canSave = changed && (!draft.enabled || canConnect)

  function edit(next: Partial<Draft>) {
    if (state.kind === 'ready') setState({ ...state, draft: { ...draft, ...next } })
    setNotice(undefined)
  }

  async function submit(action: 'test' | 'save') {
    const signal = lifecycle.current?.signal
    if (!signal || signal.aborted || busy) return
    setBusy(action)
    setNotice(undefined)
    try {
      if (action === 'test') {
        await test(draft, signal)
        if (!signal.aborted) setNotice({ ok: true, text: '连接成功，可以访问该模型。' })
      } else {
        await save(draft, signal)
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
      <label className="ha-settings-field" htmlFor={modelId}>
        模型 ID
        <Input
          id={modelId}
          value={draft.model}
          placeholder="填写模型 ID"
          autoComplete="off"
          spellCheck={false}
          maxLength={200}
          disabled={Boolean(busy)}
          onChange={(e) => edit({ model: e.target.value })}
        />
      </label>
      <a
        className="ha-settings-link"
        href="https://developers.openai.com/api/docs/models"
        target="_blank"
        rel="noreferrer"
      >
        查看 OpenAI 模型 <ExternalLink size={12} />
      </a>
      <label className="ha-settings-field" htmlFor={keyId}>
        API Key
        <Input
          id={keyId}
          type="password"
          value={draft.apiKey}
          placeholder={hasApiKey ? '已保存，留空沿用' : '输入 OpenAI API Key'}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={keyHint}
          maxLength={4096}
          disabled={Boolean(busy)}
          onChange={(e) => edit({ apiKey: e.target.value })}
        />
      </label>
      <p className="ha-settings-hint" id={keyHint}>
        密钥保存在本机 Hala 服务中。
      </p>
      <label className="ha-settings-enable">
        <input
          type="checkbox"
          checked={draft.enabled}
          disabled={Boolean(busy)}
          onChange={(e) => edit({ enabled: e.target.checked })}
        />
        新任务使用 OpenAI
      </label>
      {notice &&
        (notice.ok ? (
          <output className="ha-settings-success">{notice.text}</output>
        ) : (
          <Alert>{notice.text}</Alert>
        ))}
      <div className="ha-settings-actions">
        <Button disabled={!canConnect || Boolean(busy)} onClick={() => void submit('test')}>
          {busy === 'test' ? '正在测试…' : '测试连接'}
        </Button>
        <Button type="submit" variant="primary" disabled={!canSave || Boolean(busy)}>
          {busy === 'save' ? '正在保存…' : '保存设置'}
        </Button>
      </div>
    </form>
  )
}
