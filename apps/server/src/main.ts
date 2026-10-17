import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
import { createRuntime } from '@hala/core'
import { mcpPlugin } from '@hala/plugin-mcp'
import { openAIPlugin } from '@hala/plugin-openai'
import { skillsPlugin } from '@hala/plugin-skills'
import { webServer } from './http.ts'
import { openModelSettings } from './model-settings.ts'
import { openMcpSettings } from './mcp-settings.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const data = resolve(root, process.env.HALA_DATA_DIR || '.data')
const port = Number(process.env.PORT || 4392)
await mkdir(data, { recursive: true, mode: 0o700 })
const settings = await openModelSettings(join(data, '.model-settings.json'))
const mcp = await openMcpSettings(
  process.env.HALA_MCP_CONFIG ? resolve(root, process.env.HALA_MCP_CONFIG) : join(data, 'mcp.json'),
  Boolean(process.env.HALA_MCP_CONFIG),
)
const runtime = await createRuntime({
  profile: 'scripted',
  database: join(data, 'sessions.sqlite'),
  directory: resolve(root, process.env.HALA_WORKSPACE || 'examples/notes'),
  plugins: {
    modelProvider: openAIPlugin(() => settings.active()),
    skillProvider: skillsPlugin(
      process.env.HALA_SKILLS_DIR ? resolve(root, process.env.HALA_SKILLS_DIR) : join(data, 'skills'),
    ),
    toolProvider: mcpPlugin(mcp.controller),
  },
})
const server = webServer(runtime, join(root, 'apps/web/dist'), settings, undefined, { mcp })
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
