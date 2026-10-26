import { useId, useState } from 'react'
import {
  ColorArea,
  ColorSlider,
  ColorThumb,
  I18nProvider,
  SliderTrack,
  type Color,
} from 'react-aria-components'
import { useLocale } from '../locale.js'
import { parseHexColor, type HexColor } from '../theme.js'
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from './field.js'
import { Input } from './input.js'

/** Edits an opaque RGB color by dragging, using arrow keys, or entering a HEX value. */
export default function ColorPicker({
  value,
  onChange,
}: {
  value: HexColor
  onChange: (color: HexColor) => void
}) {
  const { locale, t } = useLocale()
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const [validateDraft, setValidateDraft] = useState(false)
  // Keep the channel values when a neutral color has no hue in its RGB representation.
  const [picked, setPicked] = useState<Color>()
  const color = parseHexColor(picked?.toString('hex') ?? null) === value ? picked : value
  const invalid = validateDraft && draft !== null && !parseHexColor(draft)

  function pick(next: Color) {
    const hex = parseHexColor(next.toString('hex'))
    setPicked(next)
    setDraft(null)
    setValidateDraft(false)
    if (hex && hex !== value) onChange(hex)
  }

  function editHex(next: string) {
    setDraft(next)
    const hex = parseHexColor(next)
    if (hex) {
      setPicked(undefined)
      if (hex !== value) onChange(hex)
    }
  }

  function finishHex() {
    if (draft === null) return
    if (parseHexColor(draft)) {
      setDraft(null)
      setValidateDraft(false)
    } else {
      setValidateDraft(true)
    }
  }

  return (
    <FieldSet className="ha-color-picker">
      <FieldLegend className="ha-sr-only">{t('colorPicker')}</FieldLegend>
      <I18nProvider locale={locale}>
        <ColorArea
          className="ha-color-picker-area"
          colorSpace="hsb"
          xChannel="saturation"
          yChannel="brightness"
          value={color}
          onChange={pick}
        >
          <ColorThumb className="ha-color-picker-thumb" />
        </ColorArea>
        <ColorSlider
          className="ha-color-picker-hue"
          aria-label={t('colorHue')}
          colorSpace="hsb"
          channel="hue"
          value={color}
          onChange={pick}
        >
          <SliderTrack className="ha-color-picker-track">
            <ColorThumb className="ha-color-picker-thumb" />
          </SliderTrack>
        </ColorSlider>
      </I18nProvider>
      <Field className="ha-color-picker-field" orientation="horizontal" data-invalid={invalid || undefined}>
        <FieldLabel htmlFor={id}>{t('hexColor')}</FieldLabel>
        <Input
          id={id}
          className="ha-color-picker-hex"
          value={draft ?? value.toUpperCase()}
          onChange={(event) => editHex(event.target.value)}
          onBlur={finishHex}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Enter') {
              event.preventDefault()
              finishHex()
            } else if (event.key === 'Escape' && draft !== null) {
              event.stopPropagation()
              setDraft(null)
              setValidateDraft(false)
            }
          }}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-error` : undefined}
        />
      </Field>
      {invalid && <FieldError id={`${id}-error`}>{t('invalidHexColor')}</FieldError>}
    </FieldSet>
  )
}
