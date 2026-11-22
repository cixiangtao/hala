import { mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
import { createRuntime, type ToolScope } from '@hala/core'
import { openAIPlugin } from '@hala/plugin-openai'
import { skillsPlugin } from '@hala/plugin-skills'
import { webServer } from './http.ts'
import { openModelSettings } from './model-settings.ts'
import { openMcpSettings } from './mcp-settings.ts'
import { openSkillSettings } from './skill-settings.ts'
import { openPluginSettings } from './plugin-settings.ts'
import { openComputerUse } from './computer-use.ts'
import { openComputerAccess } from './computer-access.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const data = resolve(root, process.env.HALA_DATA_DIR || '.data')
const port = Number(process.env.PORT || 4392)
const configuredWorkspace = process.env.HALA_WORKSPACE?.trim()
const managedWorkspaceRoot = join(root, '.hala')
await mkdir(data, { recursive: true, mode: 0o700 })
const settings = await openModelSettings(join(data, '.model-settings.json'))
const plugins = await openPluginSettings(join(data, 'plugins.json'), join(data, 'plugin-data'))
const mcp = await openMcpSettings(
  process.env.HALA_MCP_CONFIG ? resolve(root, process.env.HALA_MCP_CONFIG) : join(data, 'mcp.json'),
  Boolean(process.env.HALA_MCP_CONFIG),
  plugins.mcpServers,
)
const skills = await openSkillSettings(
  join(data, 'skill-settings.json'),
  process.env.HALA_SKILLS_DIR
    ? resolve(root, process.env.HALA_SKILLS_DIR)
    : [join(data, 'skills'), join(homedir(), '.agents', 'skills')],
  plugins.skillRoots,
)
const runtime = await createRuntime({
  profile: 'scripted',
  toolApprovals: true,
  computerAccess: await openComputerAccess(join(data, 'computer-access.json')),
  database: join(data, 'sessions.sqlite'),
  directory: configuredWorkspace ? resolve(root, configuredWorkspace) : managedWorkspaceRoot,
  managedWorkspaceRoot: configuredWorkspace ? undefined : managedWorkspaceRoot,
  legacyDefaultWorkspace: join(root, 'examples/notes'),
  plugins: {
    modelProvider: openAIPlugin(() => settings.active()),
    skillProvider: skillsPlugin(skills.catalog),
    toolProvider: {
      provide: ['toolProvider'],
      async apply(ctx) {
        ctx.effect(() => mcp.controller.close)
        const computer = await openComputerUse().catch((error: unknown) => {
          console.warn('Hala Computer Use:', error instanceof Error ? error.message : 'SDK unavailable')
        })
        if (computer) ctx.effect(() => computer.close)
        ctx.provide('toolProvider', {
          forScope: (scope: ToolScope) => [
            ...(computer?.provider.forScope(scope) ?? []),
            ...mcp.controller.provider.forScope(scope),
          ],
        })
      },
    },
  },
})
const server = webServer(runtime, join(root, 'apps/web/dist'), settings, undefined, { mcp, skills, plugins })
server.listen(port, '127.0.0.1', () => {
  const address = server.address()
  const boundPort = address && typeof address === 'object' ? address.port : port
  console.log('Hala · ' + runtime.profile + ' · http://127.0.0.1:' + boundPort)
})
async function stop() {
  server.close()
  server.closeAllConnections()
  await runtime.close()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
