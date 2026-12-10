import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { reuseLocalPath } from './local-paths.ts'
import { startLohuServer } from './start.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const workspace = (process.env.LOHU_WORKSPACE ?? process.env.HALA_WORKSPACE)?.trim()
const mcpConfig = process.env.LOHU_MCP_CONFIG ?? process.env.HALA_MCP_CONFIG
const skillsDirectory = process.env.LOHU_SKILLS_DIR ?? process.env.HALA_SKILLS_DIR
const { port, profile, close } = await startLohuServer({
  assets: join(root, 'apps/web/dist'),
  data: resolve(root, (process.env.LOHU_DATA_DIR ?? process.env.HALA_DATA_DIR) || '.data'),
  managedWorkspaceRoot: await reuseLocalPath(join(root, '.lohu'), join(root, '.hala')),
  legacyDefaultWorkspace: join(root, 'examples/notes'),
  port: Number(process.env.PORT || 4392),
  workspace: workspace ? resolve(root, workspace) : undefined,
  mcpConfig: mcpConfig ? resolve(root, mcpConfig) : undefined,
  skillsDirectory: skillsDirectory ? resolve(root, skillsDirectory) : undefined,
})
console.log('Lohu · ' + profile + ' · http://127.0.0.1:' + port)
process.once('SIGINT', close)
process.once('SIGTERM', close)
