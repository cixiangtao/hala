import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AddressInfo } from 'node:net'
import { createRuntime, service, type LoopService, type RuntimeConfig } from '@hala/core'
import { webServer } from '@hala/server'
import { SessionBusy } from '@hala/core'
import type { AgentEvent } from '@hala/core'

const directory = fileURLToPath(new URL('../examples/notes/', import.meta.url))
const base: RuntimeConfig = { directory, database: ':memory:', profile: 'scripted' }
async function listen(server: Server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return 'http://127.0.0.1:' + (server.address() as AddressInfo).port
}
function close(server: Server) {
  server.closeAllConnections()
  return new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())))
}

await test('固定循环的工具证据在重启后仍然存在', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'hala-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const config = { ...base, database: join(temp, 'sessions.sqlite') }
  const runtime = await createRuntime(config)
  const id = runtime.sessions.create()
  await runtime.start(id, '这个项目怎么启动？').done
  const session = runtime.sessions.get(id)!
  assert.equal(session.runs[0].status, 'answer')
  assert.deepEqual(
    session.runs[0].events.flatMap((e) => (e.kind === 'request' ? e.calls.map((c) => c.name) : [])),
    ['list_files', 'read_file'],
  )
  await runtime.close()
  const reopened = await createRuntime(config)
  try {
    assert.deepEqual(reopened.sessions.get(id), session)
  } finally {
    await reopened.close()
  }
})

await test('网页 API 在同一契约下运行模型循环、保留工具历史并区分截断与最终回答', async (t) => {
  const captured: { messages: { role: string; content: string; tool_call_id?: string }[] }[] = []
  const endpoint = createServer(async (req, res) => {
    const buffers = []
    for await (const chunk of req) buffers.push(chunk)
    const body = JSON.parse(Buffer.concat(buffers).toString())
    captured.push(body)
    const request = captured.length === 1
    const message = request
      ? {
          role: 'assistant',
          content: '我先查看说明。',
          tool_calls: [
            {
              type: 'function',
              id: 'call-read',
              function: { name: 'read_file', arguments: '{"path":"README.md"}' },
            },
          ],
        }
      : { role: 'assistant', content: '依照 README 运行 node index.mjs。' }
    const reason = request ? 'tool_calls' : captured.length === 3 ? 'length' : 'stop'
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ index: 0, message, finish_reason: reason }] }))
  })
  const apiBase = await listen(endpoint)
  const runtime = await createRuntime({
    ...base,
    profile: 'model',
    model: { apiKey: 'test', model: 'fixture', baseURL: apiBase },
  })
  const server = webServer(runtime, directory)
  const url = await listen(server)
  t.after(async () => {
    await close(server)
    await runtime.close()
    await close(endpoint)
  })
  const post = (path: string, data: unknown) =>
    fetch(url + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data),
    })
  const session = await (await post('/api/sessions', {})).json()
  const path = '/api/sessions/' + session.id
  assert.equal((await post(path + '/runs', { prompt: '这个项目怎么启动？' })).status, 202)
  await new Promise<void>((resolve, reject) => {
    const deadline = Date.now() + 3000
    const timer = setInterval(() => {
      if (runtime.sessions.get(session.id)?.runs[0].status !== 'running') {
        clearInterval(timer)
        resolve()
      } else if (Date.now() > deadline) {
        clearInterval(timer)
        reject(new Error('模型循环超时'))
      }
    }, 10)
  })
  const result = await (await fetch(url + path)).json()
  assert.equal(result.runs[0].status, 'answer')
  assert.equal(captured[1].messages.at(-1)?.tool_call_id, 'call-read')
  assert.match(captured[1].messages.at(-1)!.content, /node index.mjs/)
  await runtime.start(session.id, '再确认一下').done
  assert.equal(runtime.sessions.get(session.id)!.runs[1].status, 'error')
  assert.ok(captured[2].messages.some((m) => m.role === 'tool' && m.tool_call_id === 'call-read'))
})

await test('同一会话不能同时执行两次，取消后可以再用', async () => {
  const runtime = await createRuntime(base)
  try {
    const id = runtime.sessions.create()
    const first = runtime.start(id, '怎么启动')
    assert.throws(() => runtime.start(id, '再试一次'), SessionBusy)
    assert.ok(runtime.cancel(first.id))
    await first.done
    assert.equal(runtime.sessions.get(id)?.runs[0].status, 'cancelled')
    await runtime.start(id, '读取不存在的文件').done
    const last = runtime.sessions.get(id)!.runs.at(-1)!
    assert.equal(last.status, 'error')
    assert.ok(last.events.some((e: AgentEvent) => e.kind === 'result' && e.failed))
  } finally {
    await runtime.close()
  }
})

await test('模型配置缺失时报告原因', async () => {
  await assert.rejects(createRuntime({ ...base, profile: 'model' }), /OPENAI_MODEL/)
})

await test('自定义循环和工具可通过 Cordis 装配到同一会话服务', async () => {
  const runtime = await createRuntime({
    ...base,
    plugins: {
      tools: {
        name: 'clock-tools',
        provide: ['tools'],
        apply(ctx) {
          ctx.provide('tools', {
            catalog: [{ name: 'clock', description: '示例时钟', parameters: {} }],
            async execute() {
              return '12:00'
            },
          })
        },
      },
      loop: {
        name: 'clock-loop',
        provide: ['loop'],
        inject: ['tools'],
        apply(ctx) {
          const tools = service(ctx, 'tools')
          const loop: LoopService = {
            async *run() {
              yield {
                kind: 'answer',
                text: await tools.execute({ name: 'clock', args: '{}', id: 'clock-1' }),
              }
            },
          }
          ctx.provide('loop', loop)
        },
      },
    },
  })
  try {
    const id = runtime.sessions.create()
    await runtime.start(id, '几点了').done
    assert.deepEqual(runtime.sessions.get(id)?.runs[0].events, [{ kind: 'answer', text: '12:00' }])
    assert.equal(runtime.tools[0].name, 'clock')
  } finally {
    await runtime.close()
  }
})
