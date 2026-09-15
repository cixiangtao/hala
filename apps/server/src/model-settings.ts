import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { testOpenAIConnection, type OpenAIConfig } from '@hala/plugin-openai'
import type { ModelSettings } from '@hala/protocol'

interface StoredSettings extends OpenAIConfig {
  readonly enabled: boolean
}

const empty: StoredSettings = { model: '', apiKey: '', enabled: false }

export class ModelSettingsError extends Error {}

function credentials(settings: StoredSettings): OpenAIConfig {
  if (!settings.model) throw new ModelSettingsError('请填写模型 ID。')
  if (!settings.apiKey) throw new ModelSettingsError('请填写 OpenAI API Key。')
  return settings
}

function resolveSettings(input: unknown, saved: StoredSettings): StoredSettings {
  if (
    !input ||
    typeof input !== 'object' ||
    !('model' in input) ||
    typeof input.model !== 'string' ||
    !('enabled' in input) ||
    typeof input.enabled !== 'boolean' ||
    ('apiKey' in input && typeof input.apiKey !== 'string')
  ) {
    throw new ModelSettingsError('模型设置格式无效。')
  }
  const model = input.model.trim()
  const entered = 'apiKey' in input && typeof input.apiKey === 'string' ? input.apiKey.trim() : ''
  const apiKey = entered || saved.apiKey
  if (model && !/^[\w.:-]{1,200}$/.test(model)) throw new ModelSettingsError('请填写有效的模型 ID。')
  if (apiKey && !/^[!-~]{1,4096}$/.test(apiKey)) throw new ModelSettingsError('API Key 格式无效。')
  const settings = { model, apiKey, enabled: input.enabled }
  if (settings.enabled) credentials(settings)
  return settings
}

/** Opens the local settings store. Keys are only exposed to the provider snapshot. */
export async function openModelSettings(
  path: string,
  testConnection: (config: OpenAIConfig) => ReturnType<typeof testOpenAIConnection> = testOpenAIConnection,
) {
  let current = empty
  try {
    current = resolveSettings(JSON.parse(await readFile(path, 'utf8')), empty)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error('无法读取本机模型设置。')
  }

  let pending = Promise.resolve()
  return {
    public(): ModelSettings {
      const { model, enabled, apiKey } = current
      return { provider: 'openai', model, enabled, hasApiKey: Boolean(apiKey) }
    },
    active(): OpenAIConfig | undefined {
      return current.enabled ? current : undefined
    },
    save(input: unknown) {
      // Resolve omitted keys after prior writes have committed, then atomically publish the new snapshot.
      const write = pending.then(async () => {
        const next = resolveSettings(input, current)
        const temp = path + '.' + crypto.randomUUID()
        try {
          await writeFile(temp, JSON.stringify(next), { mode: 0o600, flag: 'wx' })
          await rename(temp, path)
          current = next
        } catch (error) {
          await rm(temp, { force: true }).catch(() => {})
          throw error
        }
      })
      pending = write.catch(() => {})
      return write
    },
    async test(input: unknown) {
      const candidate = credentials(resolveSettings(input, current))
      const tested = await testConnection(candidate)
      if (!tested.ok) throw new ModelSettingsError(tested.message)
    },
  }
}

export type ModelSettingsStore = Awaited<ReturnType<typeof openModelSettings>>
