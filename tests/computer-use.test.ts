import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { createRuntime, type ModelService, type ToolImage } from '@lohu/core'
import { expect, test } from 'vitest'
import { openComputerUse } from '../apps/server/src/computer-use.ts'

test('内置桌面工具只在 Work 可用，并在确认后送回当前运行的截图', async (context) => {
  const image: ToolImage = { mimeType: 'image/png', data: 'aW1hZ2UtZml4dHVyZQ==' }
  const calls: { name: string; args: unknown }[] = []
  const cleanup: string[] = []
  const computer = await openComputerUse(async () => ({
    async listToolsJson() {
      return JSON.stringify({
        tools: ['get_window_state', 'run_script'].map((name) => ({
          name,
          description: name,
          inputSchema: {
            type: 'object',
            properties: { window_id: {}, session: {}, screenshot_out_file: {} },
          },
        })),
      })
    },
    async callTool(name, args, options) {
      assert.ok(options?.signal)
      calls.push({ name, args: JSON.parse(args) })
      return {
        text: 'Calculator',
        images: [{ mimeType: image.mimeType, dataBase64: image.data }],
        isError: false,
        degraded: false,
        rawJson: image.data,
      }
    },
    async shutdown() {
      cleanup.push('shutdown')
    },
    uniffiDestroy() {
      cleanup.push('destroy')
    },
  }))
  const model: ModelService = {
    async decide(messages, tools) {
      const latest = messages.at(-1)
      if (latest?.role === 'tool') {
        assert.equal(latest.id, 'snapshot')
        assert.match(latest.text, /Calculator/)
        assert.deepEqual(latest.images, [image])
        return { kind: 'answer', text: '已查看计算器截图。' }
      }
      const snapshot = tools.find(({ name }) => name === 'computer_get_window_state')
      assert.deepEqual(snapshot?.parameters.properties, { window_id: {} })
      assert.ok(!tools.some(({ name }) => name === 'computer_run_script'))
      return {
        kind: 'tools',
        text: '',
        calls: [{ id: 'snapshot', name: 'computer_get_window_state', args: '{"window_id":17}' }],
      }
    },
  }
  const runtime = await createRuntime({
    directory: tmpdir(),
    database: ':memory:',
    profile: 'model',
    toolApprovals: true,
    plugins: {
      model: { provide: ['model'], apply: (ctx) => ctx.provide('model', model) },
      toolProvider: {
        provide: ['toolProvider'],
        apply(ctx) {
          ctx.effect(() => computer.close)
          ctx.provide('toolProvider', computer.provider)
        },
      },
    },
  })
  context.onTestFinished(() => runtime.close())
  assert.ok(!runtime.tools.some(({ name }) => name.startsWith('computer_')))
  assert.ok(runtime.workTools?.some(({ name }) => name === 'computer_get_window_state'))
  const taskId = crypto.randomUUID()
  const job = runtime.createWork({ taskId, prompt: '查看计算器' })
  const run = () => runtime.sessions.get(taskId)!.runs[0]
  const approval = () => run().events.find((event) => event.kind === 'approval')?.approval
  await expect.poll(approval).toBeDefined()
  assert.deepEqual(approval()?.target, { kind: 'computer', tool: 'computer_get_window_state' })
  assert.equal(calls.length, 0)
  assert.equal(runtime.decideApproval(taskId, approval()!.id, true), true)
  await job.done
  assert.equal(run().status, 'answer')
  assert.deepEqual(calls, [{ name: 'get_window_state', args: { window_id: 17, session: job.id } }])
  assert.ok(!JSON.stringify(run()).includes(image.data))
  await runtime.close()
  assert.deepEqual(cleanup, ['shutdown', 'destroy'])
})
