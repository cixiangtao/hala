#!/usr/bin/env node
import { mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import manifest from '../package.json' with { type: 'json' }

const help = `Usage: hala web [options]

Start the Hala workbench on this computer.

  -p, --port <port>          Port to listen on (default: 4392, or 0 for any free port)
  -w, --workspace <path>     Use an existing directory as the default workspace
  -h, --help                 Show this help
  -v, --version              Print the CLI version

HALA_DATA_DIR stores sessions, settings, and managed workspaces (default: ~/.hala).
HALA_WORKSPACE and PORT supply defaults for --workspace and --port.
`

async function run() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      port: { type: 'string', short: 'p' },
      workspace: { type: 'string', short: 'w' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  })
  const [command, extra] = positionals
  if (extra || (command && command !== 'web')) {
    throw new Error('Unknown command. Run hala --help for usage.')
  }
  if (values.version) {
    console.log(manifest.version)
    return
  }
  if (values.help || !command) {
    console.log(help.trimEnd())
    return
  }
  if (Number(process.versions.node.split('.')[0]) < 24) {
    throw new Error('Hala requires Node.js 24 or newer.')
  }

  const rawPort = values.port ?? process.env.PORT ?? '4392'
  const port = Number(rawPort)
  if (!/^\d{1,5}$/.test(rawPort) || port > 65_535) {
    throw new Error('The port must be an integer between 0 and 65535.')
  }
  const workspace = values.workspace ?? process.env.HALA_WORKSPACE?.trim()
  if (values.workspace !== undefined && !values.workspace.trim()) {
    throw new Error('--workspace requires a directory path.')
  }
  const data = resolve(process.env.HALA_DATA_DIR || join(homedir(), '.hala'))
  await mkdir(data, { recursive: true, mode: 0o700 })

  const { DatabaseSync } = await import('node:sqlite')
  const lock = new DatabaseSync(join(data, '.cli-lock.sqlite'))
  try {
    try {
      // A second runtime could otherwise recover runs that are still active in the first.
      lock.exec('BEGIN EXCLUSIVE')
    } catch (error) {
      if (error instanceof Error && 'errcode' in error && error.errcode === 5) {
        throw new Error('Another Hala CLI server is using ' + data + '.', { cause: error })
      }
      throw error
    }

    const { startHalaServer } = await import('@hala/server/start')
    const server = await startHalaServer({
      assets: fileURLToPath(new URL('./workbench/', import.meta.url)),
      data,
      managedWorkspaceRoot: join(data, 'workspaces'),
      port,
      workspace: workspace ? resolve(workspace) : undefined,
    })
    await new Promise<void>((stop) => {
      process.once('SIGINT', stop)
      process.once('SIGTERM', stop)
      console.log('Hala · http://127.0.0.1:' + server.port)
    })
    await server.close()
  } finally {
    lock.close()
  }
}

try {
  await run()
} catch (error) {
  console.error('Hala:', error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
