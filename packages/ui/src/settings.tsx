import { useId, useState } from 'react'
import { Plug, Settings, SlidersHorizontal } from 'lucide-react'
import type { Locale } from '@hala/protocol'
import { Field, FieldGroup, FieldLabel } from './components/field.js'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/tabs.js'
import { useMediaQuery } from './hooks/use-media-query.js'
import { useLocale } from './locale.js'
import { ModelConnections, type ModelConnection } from './model-settings.js'
import { Button, Dialog } from './primitives.js'

type Appearance = 'light' | 'dark'

interface SettingsSectionsProps {
  connections: readonly ModelConnection[]
  initialConnection?: string
  onLocaleChange?: (locale: Locale) => void
  appearance?: { value: Appearance; onChange: (appearance: Appearance) => void }
}

interface SettingsDialogProps extends SettingsSectionsProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Opens the workbench settings. An initial connection opens the model section and expands its row. */
export function SettingsDialog({ open, onOpenChange, ...sections }: SettingsDialogProps) {
  const { t } = useLocale()
  return (
    <Dialog
      title={t('settings')}
      className="ha-settings-dialog"
      open={open}
      onOpenChange={onOpenChange}
      trigger={
        <Button className="ha-settings-trigger" variant="ghost" aria-label={t('settings')}>
          <Settings data-icon="inline-start" aria-hidden="true" />
          <span>{t('settings')}</span>
        </Button>
      }
    >
      {open && <SettingsSections {...sections} />}
    </Dialog>
  )
}

function SettingsSections({
  connections,
  initialConnection,
  onLocaleChange,
  appearance,
}: SettingsSectionsProps) {
  const { locale, t } = useLocale()
  const compact = useMediaQuery('(max-width: 639px)')
  const hasGeneral = Boolean(onLocaleChange || appearance)
  const initialSection = initialConnection || !hasGeneral ? 'connections' : 'general'
  const [showConnections, setShowConnections] = useState(initialSection === 'connections')

  return (
    <Tabs
      className="ha-settings"
      orientation={compact ? 'horizontal' : 'vertical'}
      defaultValue={initialSection}
      onValueChange={(value) => {
        if (value === 'connections') setShowConnections(true)
      }}
    >
      <TabsList className="ha-settings-nav" variant="line" aria-label={t('settingsSections')} activateOnFocus>
        {hasGeneral && (
          <TabsTrigger value="general">
            <SlidersHorizontal data-icon="inline-start" aria-hidden="true" />
            {t('generalSettings')}
          </TabsTrigger>
        )}
        <TabsTrigger value="connections">
          <Plug data-icon="inline-start" aria-hidden="true" />
          {t('modelConnections')}
        </TabsTrigger>
      </TabsList>
      {hasGeneral && (
        <TabsContent className="ha-settings-panel" value="general">
          <header className="ha-settings-heading">
            <h3>{t('generalSettings')}</h3>
          </header>
          <FieldGroup className="ha-settings-preferences">
            {onLocaleChange && (
              <PreferenceSelect
                label={t('language')}
                value={locale}
                onChange={onLocaleChange}
                options={languageOptions}
              />
            )}
            {appearance && (
              <PreferenceSelect
                label={t('appearance')}
                value={appearance.value}
                onChange={appearance.onChange}
                options={[
                  { value: 'light', label: t('lightTheme') },
                  { value: 'dark', label: t('darkTheme') },
                ]}
              />
            )}
          </FieldGroup>
        </TabsContent>
      )}
      <TabsContent className="ha-settings-panel" value="connections" keepMounted>
        <header className="ha-settings-heading">
          <h3>{t('modelConnections')}</h3>
          <p>{t('modelConnectionsHelp')}</p>
        </header>
        {showConnections && (
          <ModelConnections connections={connections} initialConnection={initialConnection} />
        )}
      </TabsContent>
    </Tabs>
  )
}

interface PreferenceOption<Value extends string> {
  value: Value
  label: string
  lang?: Locale
}

const languageOptions: readonly PreferenceOption<Locale>[] = [
  { value: 'zh-CN', label: '简体中文', lang: 'zh-CN' },
  { value: 'en', label: 'English', lang: 'en' },
]

function PreferenceSelect<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: Value
  options: readonly PreferenceOption<Value>[]
  onChange: (value: Value) => void
}) {
  const id = useId()
  return (
    <Field className="ha-settings-preference" orientation="horizontal">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <select
        id={id}
        value={value}
        onChange={({ target }) => {
          const option = options.find(({ value }) => value === target.value)
          if (option) onChange(option.value)
        }}
      >
        {options.map(({ value, label, lang }) => (
          <option key={value} value={value} lang={lang}>
            {label}
          </option>
        ))}
      </select>
    </Field>
  )
}
