import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import type { TestProject } from 'vitest/node'

declare module 'vitest' {
  export interface ProvidedContext {
    e2eBaseURL: string
  }
}

/** Starts the production HTTP entry point with an isolated database and a free port. */
export default async function setup(project: TestProject) {
  const data = await mkdtemp(join(tmpdir(), 'lohu-e2e-'))
  const home = join(data, 'home')
  const skill = join(home, '.agents', 'skills', 'shared-review')
  await mkdir(skill, { recursive: true })
  await writeFile(
    join(skill, 'SKILL.md'),
    '---\nname: shared-review\ndescription: 共享审阅流程\n---\n审阅当前更改。',
  )
  const server = spawn(process.execPath, ['apps/server/src/main.ts'], {
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    env: {
      ...process.env,
      PORT: '0',
      LOHU_DATA_DIR: data,
      LOHU_WORKSPACE: 'examples/notes',
      LOHU_SKILLS_DIR: '',
      HOME: home,
      USERPROFILE: home,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  let launchError: Error | undefined
  server.once('error', (error) => {
    launchError = error
  })
  const closed = new Promise<void>((resolve) => server.once('close', () => resolve()))

  async function stop() {
    server.kill('SIGTERM')
    const force = setTimeout(() => server.kill('SIGKILL'), 3_000).unref()
    try {
      await closed
    } finally {
      clearTimeout(force)
      await rm(data, { recursive: true, force: true })
    }
  }

  const signal = AbortSignal.timeout(10_000)
  const output = createInterface({ input: server.stdout, signal })
  try {
    for await (const line of output) {
      const baseURL = /^Lohu · .* · (http:\/\/127\.0\.0\.1:[1-9]\d*)$/.exec(line)?.[1]
      if (!baseURL) continue
      const response = await fetch(baseURL + '/api/config', { signal })
      if (!response.ok) throw new Error('Lohu e2e server returned HTTP ' + response.status)
      await response.body?.cancel()
      project.provide('e2eBaseURL', baseURL)
      return stop
    }
    throw (
      launchError ?? new Error(signal.aborted ? 'Lohu e2e startup timed out' : 'Lohu e2e server exited early')
    )
  } catch (error) {
    await stop()
    throw error
  } finally {
    output.close()
    server.stdout.resume()
  }
}
