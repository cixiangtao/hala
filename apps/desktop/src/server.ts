import { join } from 'node:path'
import { startHalaServer } from '@hala/server/start'

const [, , assets, data] = process.argv
const parent = process.parentPort
if (!parent || !assets || !data) throw new Error('The workbench service must be started by Hala Desktop')

const port = Number(process.env.HALA_DESKTOP_PORT ?? 4393)
const service = await startHalaServer({
  assets,
  data,
  managedWorkspaceRoot: join(data, 'workspaces'),
  port,
}).catch((error: unknown) => {
  parent.postMessage(error instanceof Error ? error.message : 'The local service could not start.')
  throw error
})
parent.once('message', ({ data: command }) => {
  if (command !== 'stop') return
  void service.close().then(
    () => process.exit(0),
    (error: unknown) => {
      console.error('Hala Desktop could not close its local service', error)
      process.exit(1)
    },
  )
})
parent.postMessage(service.port)
