import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { listOpenAIModels, type OpenAIConfig } from '@hala/plugin-openai'
import { isModelId, LocalizedError, type ModelCatalog, type ModelSettings } from '@hala/protocol'

export class ModelSettingsError extends LocalizedError {}

function readKey(input: unknown): string {
  if (!input || typeof input !== 'object') throw new ModelSettingsError({ code: 'INVALID_MODEL_SETTINGS' })
  if (!('apiKey' in input)) return ''
  if (typeof input.apiKey !== 'string') throw new ModelSettingsError({ code: 'INVALID_MODEL_SETTINGS' })
  const key = input.apiKey.trim()
  if (key && !/^[!-~]{1,4096}$/.test(key)) throw new ModelSettingsError({ code: 'INVALID_API_KEY' })
  return key
}

function restore(input: unknown): OpenAIConfig {
  const apiKey = readKey(input)
  // Existing installations may still have a saved default for older API clients.
  if (input && typeof input === 'object') {
    const model =
      'defaultModel' in input
        ? input.defaultModel
        : 'enabled' in input && input.enabled === true && 'model' in input
          ? input.model
          : undefined
    if (apiKey && isModelId(model)) return { apiKey, defaultModel: model }
  }
  return { apiKey }
}

/** Opens the local credential store. Model choices are supplied with individual runs. */
export async function openModelSettings(
  path: string,
  list: (apiKey: string) => ReturnType<typeof listOpenAIModels> = listOpenAIModels,
) {
  let current: OpenAIConfig = { apiKey: '' }
  try {
    current = restore(JSON.parse(await readFile(path, 'utf8')))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error('无法读取本机模型设置。')
  }

  function keyFor(input: unknown) {
    const key = readKey(input) || current.apiKey
    if (!key) throw new ModelSettingsError({ code: 'API_KEY_REQUIRED' })
    return key
  }

  async function modelsFor(key: string) {
    const result = await list(key)
    if (!result.ok) throw new ModelSettingsError(result.notice ?? result.message)
    return result.models
  }

  let pending = Promise.resolve()
  return {
    public(): ModelSettings {
      return { provider: 'openai', hasApiKey: Boolean(current.apiKey) }
    },
    active(): OpenAIConfig | undefined {
      return current.apiKey ? current : undefined
    },
    async catalog(): Promise<ModelCatalog> {
      const { apiKey } = current
      return apiKey
        ? { configured: true, models: await modelsFor(apiKey) }
        : { configured: false, models: [] }
    },
    save(input: unknown) {
      const write = pending.then(async () => {
        const apiKey = keyFor(input)
        const next = apiKey === current.apiKey ? current : { apiKey }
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
      await modelsFor(keyFor(input))
    },
  }
}

export type ModelSettingsStore = Awaited<ReturnType<typeof openModelSettings>>
