import { basename } from 'node:path'
import { Context, type Component } from 'cordis'
import type { DirectWorkRequest, ModelRunOptions, Run, WorkRequest, WorkSource } from '@hala/protocol'
import {
  service,
  transcript,
  ModelUnavailable,
  SessionBusy,
  type AgentEvent,
  type LoopInput,
  type LoopService,
  type ModelProvider,
  type Profile,
} from './contracts.ts'
import { sqliteSessions } from './plugins/sessions.ts'
import { workspaceTools } from './plugins/tools.ts'
import { createModelLoop, scriptedLoop } from './plugins/loops.ts'
import { createWorkLoop, workTools } from './plugins/work.ts'

export interface RuntimeConfig {
  profile: Profile
  directory: string
  database: string
  /** Each replacement provides the named service through Cordis. */
  plugins?: Partial<Record<'sessions' | 'tools' | 'loop' | 'model' | 'modelProvider', Component<void>>>
}

/** The web host consumes the same session and loop contracts in either profile. */
export async function createRuntime(config: RuntimeConfig) {
  const plugins = config.plugins ?? {}
  const ctx = new Context()
  let selectModel: ModelProvider['current'] = () => undefined
  try {
    if (plugins.sessions) await ctx.use(plugins.sessions)
    else await ctx.use(sqliteSessions, config.database)
    if (plugins.tools) await ctx.use(plugins.tools)
    else await ctx.use(workspaceTools, config.directory)
    if (plugins.model) await ctx.use(plugins.model)
    if (plugins.modelProvider) {
      await ctx.use(plugins.modelProvider)
      const provider = service(ctx, 'modelProvider')
      selectModel = (name, options) => provider.current(name, options)
    } else if (config.profile === 'model' && plugins.model) {
      const model = service(ctx, 'model')
      selectModel = (name) => (name === undefined ? { service: model } : undefined)
    }
    if (config.profile === 'model' && !plugins.loop && !selectModel())
      throw new Error('模型循环需要已配置的模型插件')
    await ctx.use(plugins.loop ?? scriptedLoop)
    for (const key of ['sessions', 'tools', 'loop'] as const) service(ctx, key)
  } catch (error) {
    await ctx.fiber.dispose()
    throw error
  }

  const sessions = service(ctx, 'sessions')
  const defaultLoop = service(ctx, 'loop')
  const defaultProfile = plugins.loop ? config.profile : 'scripted'
  const tools = service(ctx, 'tools')
  const executionTools = workTools(config.directory, tools)
  const jobs = new Map<string, { controller: AbortController; done: Promise<void> }>()
  const describe = ({ catalog }: typeof tools) =>
    catalog.map(({ name, description }) => ({ name, description }))
  async function drive(id: string, loop: LoopService, input: LoopInput) {
    try {
      for await (const event of loop.run(input)) {
        // A tool may already have written a document when a cancellation arrives.
        if (event.kind !== 'result') input.signal.throwIfAborted()
        sessions.append(id, event)
        if (['answer', 'error', 'cancelled'].includes(event.kind)) return
      }
      throw new Error('循环结束时缺少终止事件')
    } catch (error) {
      let event: AgentEvent
      if (input.signal.aborted) event = { kind: 'cancelled', text: '本次运行已停止。' }
      else if (error instanceof Error && 'status' in error)
        event = {
          kind: 'error',
          text:
            '模型服务请求失败（' +
            (typeof error.status === 'number' ? String(error.status) : '连接异常') +
            '），请检查模型配置。',
        }
      else event = { kind: 'error', text: error instanceof Error ? error.message : '运行失败' }
      sessions.append(id, event)
    }
  }

  function launch(id: string, loop: LoopService, prompt: string, history: LoopInput['history']) {
    const controller = new AbortController()
    const done = drive(id, loop, { prompt, history, signal: controller.signal }).finally(() =>
      jobs.delete(id),
    )
    jobs.set(id, { controller, done })
    return { id, done }
  }

  function existingWork(taskId: string, prompt: string, source?: WorkSource) {
    const task = sessions.get(taskId)
    if (!task) return
    const job = task.runs[0]
    if (
      task.mode !== 'work' ||
      job?.prompt !== prompt ||
      task.work?.sessionId !== source?.sessionId ||
      task.work?.runId !== source?.runId
    )
      throw new SessionBusy('Work 任务标识已被使用。')
    return { id: job.id, done: jobs.get(job.id)?.done ?? Promise.resolve() }
  }

  function launchWork(
    { taskId, model, reasoningEffort, prompt }: DirectWorkRequest,
    origin?: { source: WorkSource; runs: Run[] },
  ) {
    const existing = existingWork(taskId, prompt, origin?.source)
    if (existing) return existing
    if (!sessions.beginWork) throw new SessionBusy('当前会话存储不支持 Work 任务。')
    if (model === null) throw new ModelUnavailable('Work 需要已配置的模型。')
    const options = { reasoningEffort }
    const executor = selectModel(model, options)
    const summarizer = origin && selectModel(model, options)
    if (!executor || (origin && !summarizer)) throw new ModelUnavailable('Work 需要已配置的模型。')
    const handoff = origin && summarizer ? { source: origin.runs, summarizer: summarizer.service } : undefined
    const loop = createWorkLoop(executor, executionTools, handoff)
    const id = sessions.beginWork(taskId, prompt, origin?.source)
    if (id) return launch(id, loop, prompt, [])
    const concurrent = existingWork(taskId, prompt, origin?.source)
    if (concurrent) return concurrent
    throw new SessionBusy('Work 任务未能创建，请重试。')
  }
  return {
    get profile(): Profile {
      return selectModel() ? 'model' : defaultProfile
    },
    tools: describe(tools),
    workTools: sessions.beginWork ? describe(executionTools) : undefined,
    workspace: basename(config.directory),
    get modelName() {
      return selectModel()?.name
    },
    sessions,
    start(session: string, prompt: string, model?: string | null, options?: ModelRunOptions) {
      const snapshot = sessions.get(session)
      if (!snapshot) throw new Error('会话不存在')
      if (snapshot.mode === 'work' || snapshot.work) throw new SessionBusy('请新建 Work 任务。')
      const history = transcript(snapshot.runs)
      const selected = model === null ? undefined : selectModel(model, options)
      if (!selected && (model || options?.reasoningEffort))
        throw new ModelUnavailable('所选模型不可用，请检查模型设置。')
      const loop = selected && !plugins.loop ? createModelLoop(selected, tools) : defaultLoop
      const id = sessions.begin(session, selected ? 'model' : defaultProfile, prompt)
      return launch(id, loop, prompt, history)
    },
    startWork(sessionId: string, { taskId, sourceRunId, model, reasoningEffort }: WorkRequest) {
      const source = sessions.get(sessionId)
      const index = source?.runs.findIndex(({ id }) => id === sourceRunId) ?? -1
      const origin = source?.runs[index]
      if (!source || source.mode === 'work' || source.work || !origin || origin.status !== 'answer')
        throw new SessionBusy('请选择一轮已完成的 Chat 对话。')
      return launchWork(
        { taskId, model, reasoningEffort, prompt: origin.prompt },
        {
          source: { sessionId, runId: sourceRunId },
          runs: source.runs.slice(0, index + 1),
        },
      )
    },
    createWork(request: DirectWorkRequest) {
      return launchWork(request)
    },
    cancel(run: string) {
      const job = jobs.get(run)
      job?.controller.abort()
      return !!job
    },
    async close() {
      const active = [...jobs.values()]
      for (const job of active) job.controller.abort()
      await Promise.allSettled(active.map((job) => job.done))
      await ctx.fiber.dispose()
    },
  }
}
export type Runtime = Awaited<ReturnType<typeof createRuntime>>
