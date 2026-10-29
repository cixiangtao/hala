import { useLocale, type CopyKey } from './locale.js'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowLeft, Check, ChevronDown, Cpu, Plus, Search, Settings, Terminal } from 'lucide-react'
import { isModelId, type ReasoningEffort } from '@hala/protocol'
import { Field, FieldGroup, FieldLabel } from './components/field.js'
import { InputGroup, InputGroupAddon, InputGroupInput } from './components/input-group.js'
import { Slider } from './components/slider.js'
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

function moveOptionFocus(event: KeyboardEvent<HTMLButtonElement>, beforeFirst?: () => void) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  event.preventDefault()
  const item = event.currentTarget.parentElement
  const next = event.key === 'ArrowDown' ? item?.nextElementSibling : item?.previousElementSibling
  if (next) next.querySelector('button')?.focus()
  else if (event.key === 'ArrowUp') beforeFirst?.()
}

/** Selects the model and its supported reasoning effort for the next task. */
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
  const { t } = useLocale()
  const [open, setOpen] = useState(false)
  const selected = models.find(({ id }) => id === value)
  const label = selected?.label ?? value ?? t('localMode')
  const efforts = selected?.reasoningEfforts
  const effort = reasoningEffort && efforts?.includes(reasoningEffort) ? reasoningEffort : undefined
  const effortLabel = effort ? t(effortLabels[effort]) : t('defaultEffort')
  const showEffort = configured && efforts && efforts.length > 0 && onReasoningEffortChange
  return (
    <Popover
      label={t('modelAndReasoning')}
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button
          className="ha-model-trigger"
          variant="ghost"
          aria-label={
            showEffort
              ? t('chooseModelCurrentEffort', { model: label, effort: effortLabel })
              : t('chooseModelCurrent', { model: label })
          }
          title={value ?? label}
        >
          {value ? (
            <Cpu data-icon="inline-start" aria-hidden="true" />
          ) : (
            <Terminal data-icon="inline-start" aria-hidden="true" />
          )}
          <span className="ha-model-label">{label}</span>
          {showEffort && <span className="ha-model-effort">{effortLabel}</span>}
          <ChevronDown data-icon="inline-end" aria-hidden="true" />
        </Button>
      }
    >
      {open && (
        <ModelOptions
          value={value}
          models={models}
          configured={configured}
          reasoning={
            showEffort ? (
              <ReasoningSlider
                key={value}
                value={effort}
                options={efforts}
                onChange={onReasoningEffortChange}
              />
            ) : undefined
          }
          onConfigure={
            onConfigure &&
            (() => {
              setOpen(false)
              onConfigure()
            })
          }
          onChange={(id) => {
            onChange(id)
            if (
              !onReasoningEffortChange ||
              !models.find((model) => model.id === id)?.reasoningEfforts?.length
            )
              setOpen(false)
          }}
        />
      )}
    </Popover>
  )
}

const effortLabels: Record<ReasoningEffort, CopyKey> = {
  none: 'effortOff',
  minimal: 'effortMinimal',
  low: 'effortLow',
  medium: 'effortMedium',
  high: 'effortHigh',
  xhigh: 'effortExtraHigh',
  max: 'effortMax',
}

function ReasoningSlider({
  value,
  options,
  onChange,
}: {
  value?: ReasoningEffort
  options: readonly ReasoningEffort[]
  onChange: (value?: ReasoningEffort) => void
}) {
  const { t } = useLocale()
  const steps = [undefined, ...options]
  const current = steps.indexOf(value)
  const labelFor = (index: number) => {
    const effort = steps[index]
    return effort ? t(effortLabels[effort]) : t('defaultEffort')
  }
  return (
    <div className="ha-reasoning">
      <div className="ha-reasoning-title">{t('reasoningEffort')}</div>
      <Slider
        value={current}
        min={0}
        max={steps.length - 1}
        step={1}
        thumbAlignment="center"
        style={{ paddingInline: `${50 / steps.length}%` }}
        getAriaLabel={() => t('reasoningEffort')}
        getAriaValueText={(_, index) => labelFor(index)}
        onValueChange={(index) => {
          if (typeof index === 'number') onChange(steps[index])
        }}
      />
      <div className="ha-reasoning-labels">
        {steps.map((effort, index) => (
          <Button
            key={effort ?? 'default'}
            className="ha-reasoning-label"
            variant="ghost"
            size="xs"
            tabIndex={-1}
            aria-pressed={current === index}
            onClick={() => onChange(effort)}
          >
            {labelFor(index)}
          </Button>
        ))}
      </div>
    </div>
  )
}

function ModelOptions({
  value,
  models,
  configured,
  onChange,
  onConfigure,
  reasoning,
}: ModelPickerProps & { reasoning?: ReactNode }) {
  const { t } = useLocale()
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
        onChoose={(id) => {
          setCustom(false)
          onChange(id)
        }}
      />
    )

  return (
    <div className="ha-model-menu">
      {searching ? (
        <InputGroup className="ha-model-search">
          <InputGroupAddon>
            <Search aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            ref={input}
            type="search"
            aria-label={t('searchModels')}
            placeholder={t('searchModelPlaceholder')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={onSearchKey}
          />
        </InputGroup>
      ) : (
        <div className="ha-model-menu-head">
          <span>{t('modelAndReasoning')}</span>
          {configured && (
            <IconButton
              ref={searchToggle}
              label={t('searchModels')}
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
      {reasoning}
      {configured ? (
        <div className="ha-model-results">
          <ul ref={options} className="ha-model-options" aria-label={t('availableModels')}>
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
          {visible.length === 0 && <p className="ha-model-message">{t('noModelMatches')}</p>}
        </div>
      ) : (
        <p className="ha-model-message">{t('connectToChooseModel')}</p>
      )}
      <div className="ha-model-footer">
        <Button
          className="ha-model-option ha-model-extra"
          variant="ghost"
          aria-pressed={value === null}
          onClick={() => onChange(null)}
        >
          <Terminal data-icon="inline-start" aria-hidden="true" /> <span>{t('localMode')}</span>
          {value === null && <Check data-icon="inline-end" aria-hidden="true" />}
        </Button>
        {configured ? (
          <Button className="ha-model-option ha-model-extra" variant="ghost" onClick={() => setCustom(true)}>
            <Plus data-icon="inline-start" aria-hidden="true" /> <span>{t('otherModelId')}</span>
          </Button>
        ) : onConfigure ? (
          <Button className="ha-model-option ha-model-extra" variant="ghost" onClick={onConfigure}>
            <Settings data-icon="inline-start" aria-hidden="true" /> <span>{t('openModelConnections')}</span>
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
  const { t } = useLocale()
  const [input, setInput] = useState(initial)
  const field = useRef<HTMLInputElement>(null)
  const id = useId()
  const model = input.trim()
  const valid = isModelId(model)

  useEffect(() => field.current?.focus(), [])

  return (
    <FieldGroup className="ha-model-menu ha-model-custom">
      <Button className="ha-model-extra" variant="ghost" onClick={onBack}>
        <ArrowLeft data-icon="inline-start" /> {t('backToModels')}
      </Button>
      <Field>
        <FieldLabel htmlFor={id}>{t('openAiModelId')}</FieldLabel>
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
          placeholder={t('modelIdExample')}
        />
      </Field>
      <Button className="ha-model-confirm" disabled={!valid} onClick={() => onChoose(model)}>
        {t('useModel')}
      </Button>
    </FieldGroup>
  )
}
