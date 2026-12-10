import { realpath, rmdir } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { loadAgentPlugin, type AgentPluginPackage } from '@lohu/plugin-agent-plugins'
import { objectOf } from '@lohu/plugin-mcp'
import { LocalizedError, type AgentPluginSummary, type MessageReference } from '@lohu/protocol'
import { extensionStore, readExtensionSettings } from './extension-store.ts'

interface Registration {
  id: string
  name: string
  directory: string
  enabled: boolean
}

interface InstalledPlugin {
  registration: Registration
  contents?: AgentPluginPackage
  issue?: MessageReference
}

function readRegistration(value: unknown): Registration | undefined {
  const entry = objectOf(value)
  if (
    !entry ||
    typeof entry.id !== 'string' ||
    !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(entry.id) ||
    typeof entry.name !== 'string' ||
    typeof entry.directory !== 'string' ||
    typeof entry.enabled !== 'boolean'
  )
    return
  return { id: entry.id, name: entry.name, directory: entry.directory, enabled: entry.enabled }
}

/** Registers local standard packages and contributes their enabled components to the host. */
export async function openPluginSettings(path: string, data: string) {
  const saved = objectOf(await readExtensionSettings(path))?.plugins
  const initial: InstalledPlugin[] = []
  async function inspect(registration: Registration): Promise<AgentPluginPackage> {
    const contents = await loadAgentPlugin(registration.directory, join(data, registration.id))
    if (contents.name !== registration.name) throw new LocalizedError({ code: 'AGENT_PLUGIN_CHANGED' })
    return contents
  }
  if (Array.isArray(saved)) {
    for (const value of saved) {
      const registration = readRegistration(value)
      if (
        !registration ||
        initial.some(
          (entry) =>
            entry.registration.id === registration.id || entry.registration.name === registration.name,
        )
      )
        continue
      try {
        initial.push({ registration, contents: await inspect(registration) })
      } catch (error) {
        const issue =
          error instanceof LocalizedError && error.notice
            ? error.notice
            : ({ code: 'AGENT_PLUGIN_MANIFEST_INVALID' } as const)
        initial.push({ registration, issue })
      }
    }
  }
  const store = extensionStore(path, initial, (items) => ({
    plugins: items.map(({ registration }) => registration),
  }))
  const active = () =>
    store.read().flatMap(({ registration, contents }) => (registration.enabled && contents ? [contents] : []))
  function list(): AgentPluginSummary[] {
    return store.read().map(({ registration, contents, issue }) => ({
      ...registration,
      enabled: registration.enabled && Boolean(contents),
      version: contents?.version,
      description: contents?.description,
      hasSkills: Boolean(contents?.skills),
      mcpServers: contents?.servers.map(({ name }) => name) ?? [],
      issues: issue ? [issue] : (contents?.issues ?? []),
    }))
  }
  return {
    list,
    skillRoots: () => active().flatMap(({ skills }) => (skills ? [skills] : [])),
    mcpServers: () => active().flatMap(({ servers }) => servers),
    async change(value: unknown) {
      const input = objectOf(value)
      if (!input) throw new LocalizedError({ code: 'AGENT_PLUGIN_INVALID_REQUEST' })
      await store.update(async (items) => {
        if (input.operation === 'import' && typeof input.directory === 'string') {
          const directory = isAbsolute(input.directory)
            ? await realpath(input.directory).catch(() => undefined)
            : undefined
          if (!directory) throw new LocalizedError({ code: 'AGENT_PLUGIN_MANIFEST_INVALID' })
          if (items.some(({ registration }) => registration.directory === directory))
            throw new LocalizedError({ code: 'AGENT_PLUGIN_DUPLICATE' })
          const id = crypto.randomUUID()
          const dataPath = join(data, id)
          const contents = await loadAgentPlugin(directory, dataPath)
          if (items.some(({ registration }) => registration.name === contents.name)) {
            await rmdir(dataPath).catch(() => undefined)
            throw new LocalizedError({ code: 'AGENT_PLUGIN_DUPLICATE' })
          }
          return [
            ...items,
            {
              registration: { id, name: contents.name, directory: contents.directory, enabled: false },
              contents,
            },
          ]
        }
        const item = items.find(({ registration }) => registration.id === input.id)
        if (!item) throw new LocalizedError({ code: 'AGENT_PLUGIN_NOT_FOUND' })
        if (input.operation === 'remove') return items.filter((entry) => entry !== item)
        if (input.operation !== 'toggle' || typeof input.enabled !== 'boolean')
          throw new LocalizedError({ code: 'AGENT_PLUGIN_INVALID_REQUEST' })
        const registration = { ...item.registration, enabled: input.enabled }
        const next = input.enabled
          ? { registration, contents: await inspect(registration) }
          : { ...item, registration }
        return items.map((entry) => (entry === item ? next : entry))
      })
      return list()
    },
  }
}

export type PluginSettings = Awaited<ReturnType<typeof openPluginSettings>>
