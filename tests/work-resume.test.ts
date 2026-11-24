import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { appendFile, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout } from 'node:timers/promises'
import { expect, test } from 'vitest'
import { createRuntime, SessionBusy, type ModelService, type ToolProvider } from '@hala/core'

test('进程崩溃后保留已确认结果、跳过结果不明的调用并执行尚未发出的调用', async ({ onTestFinished }) => {
  const directory = await mkdtemp(join(tmpdir(), 'hala-work-crash-'))
  const database = join(directory, 'sessions.sqlite')
  const log = join(directory, 'operations.log')
  const taskId = crypto.randomUUID()
  onTestFinished(() => rm(directory, { recursive: true, force: true }))
  const tool = { name: 'record_operation', description: 'Record a test operation', parameters: {} }
  const calls = ['confirmed', 'uncertain', 'pending'].map((id) => ({
    id,
    name: tool.name,
    args: JSON.stringify({ operation: id, payload: 'fixture' }),
  }))
  const fixture = `
    import { appendFile } from 'node:fs/promises'
    import { setTimeout } from 'node:timers/promises'
    import { createRuntime } from './packages/core/src/index.ts'
    const [directory, database, log, taskId, fixture] = process.argv.slice(1)
    const { tool, calls } = JSON.parse(fixture)
    const runtime = await createRuntime({
      directory, database, profile: 'model', plugins: {
        model: { provide: ['model'], apply: (ctx) => ctx.provide('model', {
          async decide() { return { kind: 'tools', calls, text: '' } },
        }) },
        toolProvider: { provide: ['toolProvider'], apply: (ctx) => ctx.provide('toolProvider', {
          forScope: () => [{
            catalog: [tool],
            async execute({ id }) {
              await appendFile(log, id + '\\n')
              if (id === 'uncertain') {
                process.stdout.write('dispatched\\n')
                await setTimeout(30_000)
              }
              return id + ' result'
            },
          }],
        }) },
      },
    })
    await runtime.createWork({ taskId, prompt: '执行三项操作' }).done
    await runtime.close()
  `
  const child = spawn(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      fixture,
      directory,
      database,
      log,
      taskId,
      JSON.stringify({ tool, calls }),
    ],
    { cwd: new URL('../', import.meta.url), stdio: ['ignore', 'pipe', 'inherit'] },
  )
  const exited = once(child, 'exit')
  const output = createInterface({ input: child.stdout })
  try {
    const line = await Promise.race([once(output, 'line'), exited.then(() => [])])
    expect(line).toEqual(['dispatched'])
  } finally {
    child.kill('SIGKILL')
    await exited
    output.close()
  }
  expect(await readFile(log, 'utf8')).toBe('confirmed\nuncertain\n')
  const model: ModelService = {
    async decide(messages) {
      const evidence = messages.filter((message) => message.role === 'tool')
      expect(evidence.map(({ id }) => id).slice(0, 3)).toEqual(['confirmed', 'uncertain', 'pending'])
      expect(evidence[0]?.text).toBe('confirmed result')
      expect(evidence[1]?.text).toContain('执行结果不明确')
      expect(evidence[2]?.text).toBe('pending result')
      if (evidence.length === 4) {
        expect(evidence[3]?.text).toContain('执行结果不明确')
        return { kind: 'answer', text: '已接续执行。' }
      }
      return {
        kind: 'tools',
        text: '',
        calls: [
          {
            id: 'repeat-uncertain',
            name: tool.name,
            args: '{"payload":"fixture","operation":"uncertain"}',
          },
        ],
      }
    },
  }
  const provider: ToolProvider = {
    forScope: () => [
      {
        catalog: [tool],
        async execute({ id }) {
          await appendFile(log, id + '\n')
          return id + ' result'
        },
      },
    ],
  }
  const runtime = await createRuntime({
    directory,
    database,
    profile: 'model',
    plugins: {
      model: { provide: ['model'], apply: (ctx) => ctx.provide('model', model) },
      toolProvider: { provide: ['toolProvider'], apply: (ctx) => ctx.provide('toolProvider', provider) },
    },
  })
  onTestFinished(() => runtime.close())
  const before = runtime.sessions.get(taskId)!
  const run = before.runs[0]
  expect(run.status).toBe('paused')
  expect(run.events.at(-1)?.notice).toEqual({
    code: 'WORK_PAUSED_UNCERTAIN_TOOL',
    params: { tool: tool.name },
  })
  expect(() => runtime.start(taskId, '新开一轮')).toThrow(SessionBusy)
  const resumed = runtime.resumeWork(taskId, run.id, before.cursor)
  expect(() => runtime.resumeWork(taskId, run.id, before.cursor)).toThrow(SessionBusy)
  await resumed.done
  expect(runtime.sessions.get(taskId)?.runs[0].status).toBe('answer')
  expect(await readFile(log, 'utf8')).toBe('confirmed\nuncertain\npending\n')
})

test('Work 的临时模型错误保留暂停状态，结束后才可发起下一轮', async ({ onTestFinished }) => {
  const model: ModelService = {
    async decide(messages) {
      if (messages.at(-1)?.text.endsWith('临时限流'))
        throw Object.assign(new Error('fixture rate limit'), { status: 429 })
      return { kind: 'answer', text: '已完成。' }
    },
  }
  const runtime = await createRuntime({
    directory: tmpdir(),
    database: ':memory:',
    profile: 'model',
    plugins: { model: { provide: ['model'], apply: (ctx) => ctx.provide('model', model) } },
  })
  onTestFinished(() => runtime.close())
  const taskId = crypto.randomUUID()
  const run = runtime.createWork({ taskId, prompt: '临时限流' })
  await run.done
  const snapshot = runtime.sessions.get(taskId)!
  expect(snapshot.runs[0].status).toBe('paused')
  expect(snapshot.runs[0].events.at(-1)?.notice?.code).toBe('WORK_PAUSED_MODEL')
  expect(runtime.endPausedWork(taskId, run.id, snapshot.cursor - 1)).toBe(false)
  expect(runtime.endPausedWork(taskId, run.id, snapshot.cursor)).toBe(true)
  await runtime.start(taskId, '新的要求').done
  expect(runtime.sessions.get(taskId)?.runs.map(({ status }) => status)).toEqual(['cancelled', 'answer'])
})

test.each(['token', 'time'] as const)(
  'Work 达到 %s 预算时保存待执行的调用，续跑只执行一次',
  async (limit) => {
    const calls: string[] = []
    const tool = { name: 'record_budgeted_action', description: 'Record a fixture action', parameters: {} }
    const model: ModelService = {
      async decide(messages, _tools, _signal, _instructions, reportUsage) {
        if (messages.at(-1)?.role === 'tool') return { kind: 'answer', text: '已交付。' }
        if (limit === 'time') await setTimeout(40)
        reportUsage?.({ input: 40, output: 20, total: 60 })
        return { kind: 'tools', text: '', calls: [{ id: 'write-once', name: tool.name, args: '{}' }] }
      },
    }
    const provider: ToolProvider = {
      forScope: () => [
        {
          catalog: [tool],
          async execute(call) {
            calls.push(call.id)
            return 'saved'
          },
        },
      ],
    }
    const runtime = await createRuntime({
      directory: tmpdir(),
      database: ':memory:',
      profile: 'model',
      workLimits: limit === 'token' ? { maxTokens: 50 } : { maxActiveMs: 10 },
      plugins: {
        model: { provide: ['model'], apply: (ctx) => ctx.provide('model', model) },
        toolProvider: { provide: ['toolProvider'], apply: (ctx) => ctx.provide('toolProvider', provider) },
      },
    })
    try {
      const taskId = crypto.randomUUID()
      const run = runtime.createWork({ taskId, prompt: '记录一次操作' })
      await run.done
      const snapshot = runtime.sessions.get(taskId)!
      expect(snapshot.runs[0].status).toBe('paused')
      expect(snapshot.runs[0].events.at(-1)?.notice?.code).toBe(
        limit === 'token' ? 'WORK_PAUSED_TOKEN_BUDGET' : 'WORK_PAUSED_TIME_BUDGET',
      )
      expect(calls).toEqual([])
      await runtime.resumeWork(taskId, run.id, snapshot.cursor).done
      expect(runtime.sessions.get(taskId)?.runs[0].status).toBe('answer')
      expect(calls).toEqual(['write-once'])
    } finally {
      await runtime.close()
    }
  },
)

test('Work 在相同参数和结果的工具批次连续重复时暂停', async ({ onTestFinished }) => {
  const directory = await mkdtemp(join(tmpdir(), 'hala-work-repeated-'))
  const model: ModelService = {
    async decide(messages) {
      const attempts = messages.filter((message) => message.role === 'tool').length
      return {
        kind: 'tools',
        text: '',
        calls: [
          {
            id: `read-${attempts}`,
            name: 'list_files',
            args: attempts % 2 ? '{ "path": "." }' : '{"path":"."}',
          },
        ],
      }
    },
  }
  const runtime = await createRuntime({
    directory,
    database: ':memory:',
    profile: 'model',
    plugins: { model: { provide: ['model'], apply: (ctx) => ctx.provide('model', model) } },
  })
  onTestFinished(async () => {
    await runtime.close()
    await rm(directory, { recursive: true, force: true })
  })
  const taskId = crypto.randomUUID()
  await runtime.createWork({ taskId, prompt: '检查目录' }).done
  const run = runtime.sessions.get(taskId)!.runs[0]
  expect(run.status).toBe('paused')
  expect(run.events.at(-1)?.notice?.code).toBe('WORK_PAUSED_REPEATED_TOOLS')
  expect(run.events.filter(({ kind }) => kind === 'result')).toHaveLength(3)
})
