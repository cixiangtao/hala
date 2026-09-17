import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowLeft, Check, ChevronDown, Cpu, Plus, Search, Terminal } from 'lucide-react'
import { isModelId } from '@hala/protocol'
import { Button, Input, Popover } from './primitives.js'

/** A model alias and its display label. The host supplies the catalog. */
export interface ModelOption {
  id: string
  label: string
}

interface ModelPickerProps {
  value: string | null
  models: readonly ModelOption[]
  configured: boolean
  onChange: (model: string | null) => void
}

const localMode = '本地测试模式'

/** Selects the model for the next submitted task. Null means the local test loop. */
export function ModelPicker({ value, models, configured, onChange }: ModelPickerProps) {
  const [open, setOpen] = useState(false)
  const label = models.find(({ id }) => id === value)?.label ?? value ?? localMode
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
          title={value ?? label}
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
          models={models}
          configured={configured}
          onChange={(id) => {
            onChange(id)
            setOpen(false)
          }}
        />
      )}
    </Popover>
  )
}

function ModelOptions({ value, models, configured, onChange }: ModelPickerProps) {
  const [search, setSearch] = useState('')
  const [custom, setCustom] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const options = useRef<HTMLUListElement>(null)
  const query = search.trim()
  const term = query.toLowerCase()
  const available: (Omit<ModelOption, 'id'> & { id: string | null })[] = [{ id: null, label: localMode }]
  if (configured) {
    available.push(...models)
    if (value && !models.some(({ id }) => id === value)) available.push({ id: value, label: value })
  }
  const visible = available.filter(
    ({ id, label }) => label.toLowerCase().includes(term) || id?.toLowerCase().includes(term),
  )

  useEffect(() => {
    if (!custom) input.current?.focus()
  }, [custom])

  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!term) return
      const match = visible.find(
        ({ id, label }) => id?.toLowerCase() === term || label.toLowerCase() === term,
      )
      if (match) onChange(match.id)
      else if (visible.length === 1) onChange(visible[0].id)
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

  if (custom)
    return (
      <CustomModel
        initial={isModelId(query) ? query : ''}
        onBack={() => setCustom(false)}
        onChoose={onChange}
      />
    )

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
          {visible.map(({ id, label }) => (
            <li key={id ?? ''}>
              <Button
                variant="ghost"
                className="ha-model-option"
                title={id ?? label}
                aria-pressed={value === id}
                onClick={() => onChange(id)}
                onKeyDown={moveOption}
              >
                {id ? <Cpu size={14} /> : <Terminal size={14} />}
                <span>{label}</span>
                {value === id && <Check size={15} />}
              </Button>
            </li>
          ))}
        </ul>
        {!configured && <p className="ha-model-message">在顶栏「模型设置」填写 OpenAI API Key。</p>}
        {configured && visible.length === 0 && <p className="ha-model-message">没有匹配的预设模型。</p>}
      </div>
      {configured && (
        <div className="ha-model-footer">
          <Button className="ha-model-extra" variant="ghost" onClick={() => setCustom(true)}>
            <Plus size={14} /> 其他模型 ID
          </Button>
        </div>
      )}
    </div>
  )
}

function CustomModel({
  initial,
  onBack,
  onChoose,
}: {
  initial: string
  onBack: () => void
  onChoose: (model: string) => void
}) {
  const [input, setInput] = useState(initial)
  const field = useRef<HTMLInputElement>(null)
  const id = useId()
  const model = input.trim()
  const valid = isModelId(model)

  useEffect(() => field.current?.focus(), [])

  return (
    <div className="ha-model-menu ha-model-custom">
      <Button className="ha-model-extra" variant="ghost" onClick={onBack}>
        <ArrowLeft size={14} /> 返回模型列表
      </Button>
      <label htmlFor={id}>OpenAI 模型 ID</label>
      <Input
        ref={field}
        id={id}
        value={input}
        onChange={(event) => setInput(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return
          event.preventDefault()
          if (valid) onChoose(model)
        }}
        autoComplete="off"
        spellCheck={false}
        maxLength={200}
        placeholder="例如 gpt-5.2"
      />
      <Button variant="primary" disabled={!valid} onClick={() => onChoose(model)}>
        使用模型
      </Button>
    </div>
  )
}
