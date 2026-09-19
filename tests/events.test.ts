import { test } from 'vitest'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { createRuntime } from '@hala/core'
import { webServer } from '@hala/server'
import type { Change, Session } from '@hala/protocol'

test('SSE replays missed events and follows new turns on the same connection', async (context) => {
  const directory = fileURLToPath(new URL('../examples/notes', import.meta.url))
  const rt = await createRuntime({ profile: 'scripted', directory, database: ':memory:' })
  const server = webServer(rt, directory)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  const controller = new AbortController()
  context.onTestFinished(async () => {
    controller.abort()
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await rt.close()
  })
  const id = rt.sessions.create(),
    route = url + '/api/sessions/' + id
  await rt.start(id, '这个项目怎么启动？').done
  const snapshot = (await (await fetch(route)).json()) as Session
  const changes = rt.sessions.changes(id, 0)
  assert.equal(changes.at(-1)?.sequence, snapshot.cursor)
  const previous = changes.at(-2)!.sequence
  const stream = await fetch(route + '/events?after=0', {
    headers: { 'Last-Event-ID': String(previous) },
    signal: controller.signal,
  })
  const reader = stream.body!.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  async function frame(): Promise<Change> {
    while (!pending.includes('\n\n')) {
      const result = await reader.read()
      if (result.done) throw new Error('premature end')
      pending += result.value
    }
    const end = pending.indexOf('\n\n'),
      raw = pending.slice(0, end)
    pending = pending.slice(end + 2)
    const line = raw.split('\n').find((line) => line.startsWith('data: '))
    if (!line) throw new Error('missing event data')
    return JSON.parse(line.slice(6)) as Change
  }
  assert.equal((await frame()).sequence, snapshot.cursor)
  await rt.start(id, '搜索 Node').done
  assert.equal((await frame()).event.kind, 'started')
  const latest = rt.sessions.get(id)!.runs.at(-1)!
  assert.equal(latest.status, 'answer')
  assert.ok(latest.events.some((e) => e.kind === 'result' && e.text.includes('README.md:')))
  assert.equal(rt.sessions.list()[0].count, 2)
})
