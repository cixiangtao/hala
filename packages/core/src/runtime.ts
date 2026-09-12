import { basename } from 'node:path'
import { Context, type Component } from 'cordis'
import { service, transcript, type AgentEvent, type Profile } from './contracts.ts'
import { sqliteSessions } from './plugins/sessions.ts'
import { workspaceTools } from './plugins/tools.ts'
import { openAIModel, type ModelConfig } from './plugins/model.ts'
import { modelLoop, scriptedLoop } from './plugins/loops.ts'

export interface RuntimeConfig {
  profile: Profile
  directory: string
  database: string
  model?: ModelConfig
  /** Each replacement provides the named service through Cordis. */
  plugins?: Partial<Record<'sessions' | 'tools' | 'loop' | 'model', Component<void>>>
}

/** The web host consumes the same session and loop contracts in either profile. */
export async function createRuntime(config: RuntimeConfig) {
  const plugins = config.plugins ?? {}
  const ctx = new Context()
  try {
    if (plugins.sessions) await ctx.use(plugins.sessions)
    else await ctx.use(sqliteSessions, config.database)
    if (plugins.tools) await ctx.use(plugins.tools)
    else await ctx.use(workspaceTools, config.directory)
    if (plugins.model) await ctx.use(plugins.model)
    else if (config.profile === 'model' && config.model) await ctx.use(openAIModel, config.model)
    else if (config.profile === 'model' && !plugins.loop)
      throw new Error('模型循环需要 OPENAI_API_KEY 和 OPENAI_MODEL')
    await ctx.use(plugins.loop ?? (config.profile === 'model' ? modelLoop : scriptedLoop))
    for (const key of ['sessions', 'tools', 'loop'] as const) service(ctx, key)
  } catch (error) {
    await ctx.fiber.dispose()
    throw error
  }

  const sessions = service(ctx, 'sessions')
  const loop = service(ctx, 'loop')
  const jobs = new Map<string, { controller: AbortController; done: Promise<void> }>()
  async function drive(id: string, input: Parameters<typeof loop.run>[0]) {
    try {
      for await (const event of loop.run(input)) {
        input.signal.throwIfAborted()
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
  return {
    profile: config.profile,
    tools: service(ctx, 'tools').catalog.map(({ name, description }) => ({ name, description })),
    workspace: basename(config.directory),
    modelName: config.profile === 'model' ? config.model?.model : undefined,
    sessions,
    start(session: string, prompt: string) {
      const snapshot = sessions.get(session)
      if (!snapshot) throw new Error('会话不存在')
      const history = transcript(snapshot.runs)
      const id = sessions.begin(session, config.profile, prompt)
      const controller = new AbortController()
      const done = drive(id, { prompt, history, signal: controller.signal }).finally(() => jobs.delete(id))
      jobs.set(id, { controller, done })
      return { id, done }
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
