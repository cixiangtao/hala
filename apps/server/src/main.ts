import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
import { createRuntime } from '@hala/core'
import { webServer } from './http.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const data = resolve(root, process.env.HALA_DATA_DIR || '.data')
const port = Number(process.env.PORT || 4392)
const profile = process.env.AGENT_PROFILE || 'scripted'
if (profile !== 'scripted' && profile !== 'model') throw new Error('AGENT_PROFILE 需为 scripted 或 model')
const { OPENAI_API_KEY: apiKey, OPENAI_MODEL: model } = process.env
await mkdir(data, { recursive: true })
const runtime = await createRuntime({
  profile,
  database: join(data, 'sessions.sqlite'),
  directory: resolve(root, process.env.HALA_WORKSPACE || 'examples/notes'),
  model: apiKey && model ? { apiKey, model, baseURL: process.env.OPENAI_BASE_URL || undefined } : undefined,
})
const server = webServer(runtime, join(root, 'apps/web/dist'))
server.listen(port, '127.0.0.1', () => console.log('Hala · ' + profile + ' · http://127.0.0.1:' + port))
async function stop() {
  server.close()
  server.closeAllConnections()
  await runtime.close()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
