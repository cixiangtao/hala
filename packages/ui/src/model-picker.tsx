import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowLeft, Check, ChevronDown, Cpu, Plus, Search, Settings, Terminal } from 'lucide-react'
import { isModelId, type ReasoningEffort } from '@hala/protocol'
import { Field, FieldGroup, FieldLabel } from './components/field.js'
import { Button, IconButton, Input, Popover } from './primitives.js'

/** A model alias and the capabilities available to the composer. The host supplies the catalog. */
export interface ModelOption {
  id: string
  label: string
  reasoningEfforts?: readonly ReasoningEffort[]
}

interface ModelPickerProps {
  value: string | null
  models: readonly ModelOption[]
  configured: boolean
  onChange: (model: string | null) => void
  onConfigure?: () => void
}

const localMode = '本地测试模式'

function moveOptionFocus(event: KeyboardEvent<HTMLButtonElement>, beforeFirst?: () => void) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  event.preventDefault()
  const item = event.currentTarget.parentElement
  const next = event.key === 'ArrowDown' ? item?.nextElementSibling : item?.previousElementSibling
  if (next) next.querySelector('button')?.focus()
  else if (event.key === 'ArrowUp') beforeFirst?.()
}

/** Selects the model for the next submitted task. Null means the local test loop. */
export function ModelPicker({
  value,
  models,
  configured,
  onChange,
  onConfigure,
  reasoningEffort,
  onReasoningEffortChange,
}: ModelPickerProps & {
  reasoningEffort?: ReasoningEffort
  onReasoningEffortChange?: (value?: ReasoningEffort) => void
}) {
  const [open, setOpen] = useState(false)
  const selected = models.find(({ id }) => id === value)
  const label = selected?.label ?? value ?? localMode
  const efforts = selected?.reasoningEfforts
  return (
    <div className="ha-model-controls">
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
            {value ? <Cpu data-icon="inline-start" /> : <Terminal data-icon="inline-start" />}
            <span>{label}</span>
            <ChevronDown data-icon="inline-end" />
          </Button>
        }
      >
        {open && (
          <ModelOptions
            value={value}
            models={models}
            configured={configured}
            onConfigure={
              onConfigure &&
              (() => {
                setOpen(false)
                onConfigure()
              })
            }
            onChange={(id) => {
              onChange(id)
              setOpen(false)
            }}
          />
        )}
      </Popover>
      {configured && efforts?.length && onReasoningEffortChange ? (
        <ReasoningPicker
          key={value}
          value={reasoningEffort && efforts.includes(reasoningEffort) ? reasoningEffort : undefined}
          options={efforts}
          onChange={onReasoningEffortChange}
        />
      ) : null}
    </div>
  )
}

const effortLabels: Record<ReasoningEffort, string> = {
  none: '关闭',
  minimal: '最小',
  low: '低',
  medium: '中',
  high: '高',
  xhigh: '极高',
  max: '最高',
}

function ReasoningPicker({
  value,
  options,
  onChange,
}: {
  value?: ReasoningEffort
  options: readonly ReasoningEffort[]
  onChange: (value?: ReasoningEffort) => void
}) {
  const [open, setOpen] = useState(false)
  const label = value ? effortLabels[value] : '默认'
  return (
    <Popover
      label="推理强度"
      className="ha-reasoning-popover"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button
          className="ha-model-trigger ha-reasoning-trigger"
          variant="ghost"
          aria-label={'推理强度，当前 ' + label}
        >
          <span>推理 · {label}</span>
          <ChevronDown data-icon="inline-end" />
        </Button>
      }
    >
      {open && (
        <ul className="ha-model-options ha-reasoning-options" aria-label="可选推理档位">
          {[undefined, ...options].map((effort) => (
            <li key={effort ?? 'default'}>
              <Button
                variant="ghost"
                className="ha-model-option"
                aria-pressed={value === effort}
                onKeyDown={moveOptionFocus}
                onClick={() => {
                  onChange(effort)
                  setOpen(false)
                }}
              >
                <span>{effort ? effortLabels[effort] : '默认'}</span>
                {value === effort && <Check data-icon="inline-end" />}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Popover>
  )
}

function ModelOptions({ value, models, configured, onChange, onConfigure }: ModelPickerProps) {
  const [search, setSearch] = useState('')
  const [searching, setSearching] = useState(false)
  const [custom, setCustom] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const searchToggle = useRef<HTMLButtonElement>(null)
  const options = useRef<HTMLUListElement>(null)
  const query = search.trim()
  const term = query.toLowerCase()
  const available =
    value && !models.some(({ id }) => id === value) ? [...models, { id: value, label: value }] : models
  const visible = available.filter(
    ({ id, label }) => label.toLowerCase().includes(term) || id.toLowerCase().includes(term),
  )

  useEffect(() => {
    if (searching && !custom) input.current?.focus()
  }, [searching, custom])

  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!term) return
      const match = visible.find(({ id, label }) => id.toLowerCase() === term || label.toLowerCase() === term)
      if (match) onChange(match.id)
      else if (visible.length === 1) onChange(visible[0].id)
      else if (visible.length === 0 && isModelId(query)) setCustom(true)
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      options.current?.querySelector('button')?.focus()
    }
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
      {searching ? (
        <div className="ha-model-search">
          <Search size={15} aria-hidden="true" />
          <Input
            ref={input}
            type="search"
            aria-label="搜索模型"
            placeholder="按名称或 ID 搜索"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={onSearchKey}
          />
        </div>
      ) : (
        <div className="ha-model-menu-head">
          <span>选择模型</span>
          {configured && (
            <IconButton
              ref={searchToggle}
              label="搜索模型"
              className="ha-model-search-toggle"
              variant="ghost"
              onClick={() => setSearching(true)}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowDown') return
                event.preventDefault()
                options.current?.querySelector('button')?.focus()
              }}
            >
              <Search size={15} aria-hidden="true" />
            </IconButton>
          )}
        </div>
      )}
      {configured ? (
        <div className="ha-model-results">
          <ul ref={options} className="ha-model-options" aria-label="可选模型">
            {visible.map(({ id, label }) => (
              <li key={id}>
                <Button
                  variant="ghost"
                  className="ha-model-option"
                  title={id}
                  aria-pressed={value === id}
                  onClick={() => onChange(id)}
                  onKeyDown={(event) =>
                    moveOptionFocus(event, () => (input.current ?? searchToggle.current)?.focus())
                  }
                >
                  <span>{label}</span>
                  {value === id && <Check data-icon="inline-end" aria-hidden="true" />}
                </Button>
              </li>
            ))}
          </ul>
          {visible.length === 0 && <p className="ha-model-message">没有匹配的预设模型。</p>}
        </div>
      ) : (
        <p className="ha-model-message">连接 OpenAI 后即可选择模型。</p>
      )}
      <div className="ha-model-footer">
        <Button
          className="ha-model-option ha-model-extra"
          variant="ghost"
          aria-pressed={value === null}
          onClick={() => onChange(null)}
        >
          <Terminal data-icon="inline-start" aria-hidden="true" /> <span>{localMode}</span>
          {value === null && <Check data-icon="inline-end" aria-hidden="true" />}
        </Button>
        {configured ? (
          <Button className="ha-model-option ha-model-extra" variant="ghost" onClick={() => setCustom(true)}>
            <Plus data-icon="inline-start" aria-hidden="true" /> <span>其他模型 ID</span>
          </Button>
        ) : onConfigure ? (
          <Button className="ha-model-option ha-model-extra" variant="ghost" onClick={onConfigure}>
            <Settings data-icon="inline-start" aria-hidden="true" /> <span>打开模型接入</span>
          </Button>
        ) : null}
      </div>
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
    <FieldGroup className="ha-model-menu ha-model-custom">
      <Button className="ha-model-extra" variant="ghost" onClick={onBack}>
        <ArrowLeft data-icon="inline-start" /> 返回模型列表
      </Button>
      <Field>
        <FieldLabel htmlFor={id}>OpenAI 模型 ID</FieldLabel>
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
          placeholder="例如 gpt-6.2-sol"
        />
      </Field>
      <Button className="ha-model-confirm" disabled={!valid} onClick={() => onChoose(model)}>
        使用模型
      </Button>
    </FieldGroup>
  )
}
