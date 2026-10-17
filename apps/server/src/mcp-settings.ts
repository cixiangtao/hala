import { dirname } from 'node:path'
import {
  createMcpController,
  mcpName,
  objectOf,
  parseMcpServer,
  readMcpConfig,
  type McpServer,
} from '@hala/plugin-mcp'
import { LocalizedError, type McpConnection } from '@hala/protocol'
import { extensionStore } from './extension-store.ts'

/** Keeps manual MCP settings in the existing file and shares live connections with the runtime. */
export async function openMcpSettings(
  path: string,
  required = false,
  external = () => [] as readonly McpServer[],
) {
  const directory = dirname(path)
  const store = extensionStore(path, await readMcpConfig(path, required))
  function localServers() {
    return Object.entries(store.read().mcpServers).flatMap(([name, value]) => {
      try {
        return [parseMcpServer(name, value, directory)]
      } catch {
        return []
      }
    })
  }
  function servers() {
    const manual = localServers()
    const names = new Set(manual.map(({ name }) => name))
    return [...manual, ...external().filter(({ name }) => !names.has(name))]
  }
  const controller = createMcpController(servers)

  function list(): McpConnection[] {
    return servers().map(({ name, description, enabled, modes, transport, source }) => {
      const common = {
        name,
        description,
        enabled: enabled !== false,
        modes: [...modes],
        connected: controller.connected(name),
        source,
      }
      if ('url' in transport)
        return {
          ...common,
          type: 'streamable-http',
          url: transport.url.href,
          hasCredentials: Boolean(Object.keys(transport.headers ?? {}).length),
        }
      return {
        ...common,
        type: 'stdio',
        command: transport.command,
        args: transport.args,
        cwd: transport.cwd,
        hasCredentials: Boolean(Object.keys(transport.env ?? {}).length),
      }
    })
  }

  return {
    controller,
    list,
    async change(value: unknown) {
      const input = objectOf(value)
      if (!input || typeof input.name !== 'string' || !mcpName.test(input.name))
        throw new LocalizedError({ code: 'INVALID_MCP_CONNECTION' })
      const { name, operation } = input
      await store.update((document) => {
        const entries = { ...document.mcpServers }
        const previous = Object.hasOwn(entries, name) ? objectOf(entries[name]) : undefined
        if (operation === 'toggle' || operation === 'remove') {
          if (!previous) throw new LocalizedError({ code: 'INVALID_MCP_CONNECTION' })
          if (operation === 'remove') delete entries[name]
          else {
            if (typeof input.enabled !== 'boolean')
              throw new LocalizedError({ code: 'INVALID_MCP_CONNECTION' })
            if (input.enabled) validate(name, previous, directory)
            entries[name] = { ...previous, enabled: input.enabled }
          }
        } else if (operation === 'save') {
          if (
            Boolean(previous) !== (input.edit === true) ||
            external().some((server) => server.name === name)
          )
            throw new LocalizedError({ code: 'MCP_CONNECTION_EXISTS' })
          const next = connectionFields(input, previous)
          validate(name, next, directory)
          Object.defineProperty(entries, name, {
            value: next,
            enumerable: true,
            configurable: true,
            writable: true,
          })
        } else throw new LocalizedError({ code: 'INVALID_MCP_CONNECTION' })
        return { ...document, mcpServers: entries }
      })
      controller.refresh()
      return list()
    },
    async test(value: unknown) {
      const name = objectOf(value)?.name
      if (typeof name !== 'string' || !mcpName.test(name))
        throw new LocalizedError({ code: 'INVALID_MCP_CONNECTION' })
      return controller.inspect(name)
    },
  }
}

function validate(name: string, value: unknown, directory: string) {
  try {
    parseMcpServer(name, value, directory)
  } catch {
    throw new LocalizedError({ code: 'INVALID_MCP_CONNECTION' })
  }
}

function connectionFields(input: Record<string, unknown>, previous?: Record<string, unknown>) {
  const { description, enabled, modes, type } = input
  if (typeof description !== 'string' || typeof enabled !== 'boolean' || !Array.isArray(modes))
    throw new LocalizedError({ code: 'INVALID_MCP_CONNECTION' })
  const common = { description, enabled, modes, type }
  if (type === 'stdio')
    return {
      ...common,
      command: input.command,
      args: input.args,
      cwd: input.cwd,
      env: input.env ?? previous?.env,
    }
  if (type === 'streamable-http')
    return { ...common, url: input.url, headers: input.headers ?? previous?.headers }
  throw new LocalizedError({ code: 'INVALID_MCP_CONNECTION' })
}

export type McpSettings = Awaited<ReturnType<typeof openMcpSettings>>
