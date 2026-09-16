import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown, Cpu, Search, Terminal } from 'lucide-react'
import type { ModelCatalog } from '@hala/protocol'
import { Button, Input, Popover } from './primitives.js'

interface ModelPickerProps {
  value: string | null
  onChange: (model: string | null) => void
  load: (signal: AbortSignal) => Promise<ModelCatalog>
}

const localMode = '本地测试模式'

/** Selects the model for the next submitted task. Null means the local test loop. */
export function ModelPicker({ value, onChange, load }: ModelPickerProps) {
  const [open, setOpen] = useState(false)
  const label = value ?? localMode
  return (
    <Popover
      label="选择模型"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button
          className="ha-model-trigger"
          variant="ghost"
          aria-label={'选择模型，当前 ' + label}
          title={label}
        >
          {value ? <Cpu size={15} /> : <Terminal size={15} />}
          <span>{label}</span>
          <ChevronDown size={13} />
        </Button>
      }
    >
      {open && (
        <ModelOptions
          value={value}
          load={load}
          onChange={(id) => {
            onChange(id)
            setOpen(false)
          }}
        />
      )}
    </Popover>
  )
}

type CatalogState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | ({ kind: 'ready' } & ModelCatalog)

function ModelOptions({ value, load, onChange }: ModelPickerProps) {
  const [state, setState] = useState<CatalogState>({ kind: 'loading' })
  const [attempt, retry] = useState(0)
  const [search, setSearch] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const options = useRef<HTMLUListElement>(null)
  const term = search.trim().toLowerCase()
  const models = state.kind === 'ready' ? state.models : []
  const visible = [null, ...models].filter((id) => (id ?? localMode).toLowerCase().includes(term))

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal).then(
      (catalog) => {
        if (!controller.signal.aborted) setState({ ...catalog, kind: 'ready' })
      },
      (error: unknown) => {
        if (!controller.signal.aborted)
          setState({
            kind: 'error',
            message:
              error instanceof Error && !(error instanceof TypeError) ? error.message : '暂时无法加载模型。',
          })
      },
    )
    return () => controller.abort()
  }, [load, attempt])

  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!term) return
      const match = visible.find((id) => (id ?? localMode).toLowerCase() === term)
      if (match !== undefined) onChange(match)
      else if (visible.length === 1) onChange(visible[0])
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      options.current?.querySelector('button')?.focus()
    }
  }

  function moveOption(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const item = event.currentTarget.parentElement
    const next = event.key === 'ArrowDown' ? item?.nextElementSibling : item?.previousElementSibling
    if (next) next.querySelector('button')?.focus()
    else if (event.key === 'ArrowUp') input.current?.focus()
  }

  return (
    <div className="ha-model-menu">
      <div className="ha-model-search">
        <Search size={15} />
        <Input
          ref={input}
          type="search"
          aria-label="搜索模型"
          placeholder="搜索模型"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={onSearchKey}
        />
      </div>
      <div className="ha-model-results">
        <ul ref={options} className="ha-model-options" aria-label="可选模型">
          {visible.map((id) => (
            <li key={id ?? ''}>
              <Button
                variant="ghost"
                className="ha-model-option"
                title={id ?? localMode}
                aria-pressed={value === id}
                onClick={() => onChange(id)}
                onKeyDown={moveOption}
              >
                {id ? <Cpu size={14} /> : <Terminal size={14} />}
                <span>{id ?? localMode}</span>
                {value === id && <Check size={15} />}
              </Button>
            </li>
          ))}
        </ul>
        {state.kind === 'loading' && <output className="ha-model-message">正在加载 OpenAI 模型…</output>}
        {state.kind === 'error' && (
          <div className="ha-model-message">
            <p role="alert">{state.message}</p>
            <Button
              onClick={() => {
                setState({ kind: 'loading' })
                retry(attempt + 1)
              }}
            >
              重试
            </Button>
          </div>
        )}
        {state.kind === 'ready' && !state.configured && (
          <p className="ha-model-message">在顶栏「模型设置」填写 OpenAI API Key。</p>
        )}
        {state.kind === 'ready' && state.configured && visible.length === 0 && (
          <p className="ha-model-message">没有匹配的模型。</p>
        )}
        {state.kind === 'ready' && state.configured && !term && models.length === 0 && (
          <p className="ha-model-message">此账号暂无可选的对话模型。</p>
        )}
      </div>
    </div>
  )
}
