import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const root = await mkdtemp(join(tmpdir(), 'lohu-cli-smoke-'))
const env = { ...process.env, LOHU_DATA_DIR: join(root, 'data') }
const child = spawn('lohu', ['web', '--port', '0', '--workspace', root], {
  cwd: root,
  env,
  stdio: ['ignore', 'pipe', 'inherit'],
})
const closed = new Promise<void>((done) => child.once('close', () => done()))

try {
  await writeFile(join(root, 'README.md'), 'Lohu packaged CLI smoke test\n')
  const origin = await new Promise<string>((ready, fail) => {
    const timer = setTimeout(() => fail(new Error('Timed out starting Lohu')), 15_000)
    child.once('error', fail)
    child.once('close', (code) => {
      clearTimeout(timer)
      fail(new Error('Lohu exited before starting: ' + code))
    })
    let output = ''
    child.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
      output += chunk
      const address = /http:\/\/127\.0\.0\.1:\d+/.exec(output)?.[0]
      if (address) {
        clearTimeout(timer)
        ready(address)
      }
    })
  })
  await assert.rejects(
    promisify(execFile)('lohu', ['web', '--port', '0'], { cwd: root, env, timeout: 5000 }),
    /Another Lohu CLI server is using/,
  )

  const get = (path: string) => fetch(origin + path, { signal: AbortSignal.timeout(8000) })
  const post = (path: string, body: Record<string, unknown>) =>
    fetch(origin + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    })

  const page = await get('/')
  assert.equal(page.status, 200)
  const script = /<script[^>]+src="(\/assets\/[^"]+\.js)"/.exec(await page.text())?.[1]
  assert.ok(script, 'The packaged workbench references a JavaScript bundle')
  const assets = await get(script)
  assert.equal(assets.status, 200)
  await assets.body?.cancel()
  assert.equal((await get('/api/config')).status, 200)

  const session = await post('/api/sessions', {})
  assert.equal(session.status, 201)
  const { id } = (await session.json()) as { id: string }
  const run = await post('/api/sessions/' + id + '/runs', { prompt: 'List files', model: null })
  assert.equal(run.status, 202)
  const events = await get('/api/sessions/' + id + '/events')
  assert.equal(events.status, 200)
  const reader = events.body?.getReader()
  assert.ok(reader)
  try {
    const decoder = new TextDecoder()
    let output = ''
    while (!output.includes('"kind":"answer"')) {
      const part = await reader.read()
      assert.equal(part.done, false, 'The task must emit an answer')
      output += decoder.decode(part.value, { stream: true })
    }
  } finally {
    await reader.cancel()
  }

  console.log(
    'Lohu package smoke passed: startup, data-directory isolation, bundled Web assets, and a local run.',
  )
} finally {
  child.kill('SIGTERM')
  const timer = setTimeout(() => child.kill('SIGKILL'), 5000)
  await closed
  clearTimeout(timer)
  await rm(root, { recursive: true, force: true })
}
