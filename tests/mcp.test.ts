import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRuntime, type ModelService } from '@hala/core'
import { mcpPlugin } from '@hala/plugin-mcp'
import { skillsPlugin } from '@hala/plugin-skills'
import { expect, test } from 'vitest'

test('MCP stdio 在模型需要时才启动，并复用连接调用搜索到的工具', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'hala-mcp-'))
  const config = join(directory, 'mcp.json')
  const script = join(directory, 'server.mjs')
  const log = join(directory, 'connections')
  await writeFile(
    script,
    `import { appendFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
appendFileSync(process.argv[2], 'started\\n')
process.once('exit', () => appendFileSync(process.argv[2], 'stopped\\n'))
const input = createInterface({ input: process.stdin })
for await (const line of input) {
  const { id, method, params } = JSON.parse(line)
  if (id === undefined) continue
  let result
  if (method === 'initialize') result = {
    protocolVersion: params.protocolVersion,
    capabilities: { tools: {} },
    serverInfo: { name: 'local-fixture', version: '1' },
  }
  if (method === 'tools/list') result = params?.cursor ? {
    tools: [{ name: 'echo', inputSchema: { type: 'object', properties: { value: { type: 'string' } } } }],
  } : {
    tools: [{ name: 'unused', inputSchema: { type: 'object' } }], nextCursor: 'next',
  }
  if (method === 'tools/call') result = { content: [{ type: 'text', text: params.arguments.value }] }
  console.log(JSON.stringify({ id, jsonrpc: '2.0', result }))
}`,
  )
  await writeFile(
    config,
    JSON.stringify({
      mcpServers: { fixture: { command: process.execPath, args: [script, log], modes: ['chat'] } },
    }),
  )
  const model: ModelService = {
    async decide(messages, tools) {
      assert.ok(!tools.some(({ name }) => name === 'echo'))
      const last = messages.at(-1)
      if (last?.role === 'user') {
        return {
          kind: 'tools',
          text: '',
          calls: [{ id: 'search', name: 'mcp_search_tools', args: '{"server":"fixture","query":"echo"}' }],
        }
      }
      if (last?.role === 'tool' && last.id === 'search') {
        assert.match(last.text, /"name":"echo"/)
        assert.match(last.text, /"inputSchema"/)
        assert.doesNotMatch(last.text, /unused/)
        return {
          kind: 'tools',
          text: '',
          calls: [
            {
              id: 'echo',
              name: 'mcp_call_tool',
              args: '{"server":"fixture","tool":"echo","arguments":{"value":"来自 MCP"}}',
            },
          ],
        }
      }
      assert.equal(last?.role, 'tool')
      return { kind: 'answer', text: last?.role === 'tool' ? last.text : '' }
    },
  }
  try {
    const runtime = await createRuntime({
      directory,
      database: ':memory:',
      profile: 'model',
      plugins: {
        model: { provide: ['model'], apply: (ctx) => ctx.provide('model', model) },
        toolProvider: mcpPlugin(config),
      },
    })
    try {
      assert.ok(runtime.tools.some(({ name }) => name === 'mcp_search_tools'))
      assert.ok(!runtime.workTools?.some(({ name }) => name === 'mcp_search_tools'))
      assert.ok(!existsSync(log))
      const session = runtime.createSession()
      await runtime.start(session, '使用本地 MCP').done
      assert.equal(runtime.sessions.get(session)?.runs[0].events.at(-1)?.text, '来自 MCP')
      assert.equal(await readFile(log, 'utf8'), 'started\n')
    } finally {
      await runtime.close()
    }
    assert.equal(await readFile(log, 'utf8'), 'started\nstopped\n')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('Work 可以通过 Skill 调用 Streamable HTTP MCP 并保留请求头', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'hala-mcp-http-'))
  const config = join(directory, 'mcp.json')
  const skills = join(directory, '.agents', 'skills', 'service-status')
  await mkdir(skills, { recursive: true })
  await writeFile(
    join(skills, 'SKILL.md'),
    '---\nname: service-status\ndescription: 获取远程状态\n---\n调用 remote 的 read_status 工具。',
  )
  const received: string[] = []
  const server = createServer(async (req, res) => {
    if (req.method !== 'POST') {
      res.writeHead(405).end()
      return
    }
    req.setEncoding('utf8')
    let body = ''
    for await (const chunk of req) body += String(chunk)
    const request = JSON.parse(body) as { id?: number; method: string; params?: { protocolVersion?: string } }
    if (req.headers.authorization !== 'Bearer fixture-token') {
      res.writeHead(401).end()
      return
    }
    received.push(request.method)
    if (request.id === undefined) {
      res.writeHead(202).end()
      return
    }
    const result = {
      initialize: {
        protocolVersion: request.params?.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: 'http-fixture', version: '1' },
      },
      'tools/list': { tools: [{ name: 'read_status', inputSchema: { type: 'object' } }] },
      'tools/call': { content: [], structuredContent: { status: 'ready' } },
    }[request.method]
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ id: request.id, jsonrpc: '2.0', result }))
  })
  server.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/mcp'
    await writeFile(
      config,
      JSON.stringify({
        mcpServers: { remote: { url, modes: ['work'], headers: { Authorization: 'Bearer fixture-token' } } },
      }),
    )
    const model: ModelService = {
      async decide(messages, tools, _signal, instructions) {
        assert.ok(tools.some(({ name }) => name === 'mcp_call_tool'))
        assert.match(instructions ?? '', /调用 remote 的 read_status 工具。/)
        const match = messages.at(-1)
        if (match?.role === 'tool') return { kind: 'answer', text: match.text }
        return {
          kind: 'tools',
          text: '',
          calls: [
            {
              id: 'read',
              name: 'mcp_call_tool',
              args: '{"server":"remote","tool":"read_status","arguments":{}}',
            },
          ],
        }
      },
    }
    const runtime = await createRuntime({
      directory,
      database: ':memory:',
      profile: 'model',
      toolApprovals: true,
      plugins: {
        modelProvider: {
          provide: ['modelProvider'],
          apply: (ctx) => ctx.provide('modelProvider', { current: () => ({ service: model }) }),
        },
        toolProvider: mcpPlugin(config),
        skillProvider: skillsPlugin(join(directory, 'global-skills')),
      },
    })
    try {
      assert.ok(!runtime.tools.some(({ name }) => name === 'mcp_call_tool'))
      const taskId = crypto.randomUUID()
      const job = runtime.createWork({ taskId, prompt: '$service-status 获取服务状态' })
      const request = () =>
        runtime.sessions.get(taskId)?.runs[0].events.find((event) => event.kind === 'approval')?.approval
      await expect.poll(request).toBeDefined()
      const approval = request()!
      assert.deepEqual(approval.target, { kind: 'mcp', server: 'remote', tool: 'read_status' })
      assert.ok(!received.includes('tools/call'))
      assert.equal(runtime.decideApproval(crypto.randomUUID(), approval.id, true), false)
      assert.equal(runtime.decideApproval(taskId, approval.id, true), true)
      assert.equal(runtime.decideApproval(taskId, approval.id, true), false)
      await job.done
      assert.equal(runtime.sessions.get(taskId)?.runs[0].events.at(-1)?.text, '{"status":"ready"}')
      assert.deepEqual(
        received.filter((method) => method.startsWith('tools/')),
        ['tools/list', 'tools/call'],
      )
    } finally {
      await runtime.close()
    }
  } finally {
    server.closeAllConnections()
    server.close()
    await rm(directory, { recursive: true, force: true })
  }
})
