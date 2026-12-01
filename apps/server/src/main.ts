import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startHalaServer } from './start.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const workspace = process.env.HALA_WORKSPACE?.trim()
const { port, profile, close } = await startHalaServer({
  assets: join(root, 'apps/web/dist'),
  data: resolve(root, process.env.HALA_DATA_DIR || '.data'),
  managedWorkspaceRoot: join(root, '.hala'),
  legacyDefaultWorkspace: join(root, 'examples/notes'),
  port: Number(process.env.PORT || 4392),
  workspace: workspace ? resolve(root, workspace) : undefined,
  mcpConfig: process.env.HALA_MCP_CONFIG ? resolve(root, process.env.HALA_MCP_CONFIG) : undefined,
  skillsDirectory: process.env.HALA_SKILLS_DIR ? resolve(root, process.env.HALA_SKILLS_DIR) : undefined,
})
console.log('Hala · ' + profile + ' · http://127.0.0.1:' + port)
process.once('SIGINT', close)
process.once('SIGTERM', close)
