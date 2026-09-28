import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Runtime } from '@hala/core'
import {
  isModelId,
  isReasoningEffort,
  type ContextPreviewRequest,
  type DirectWorkRequest,
  type RunRequest,
  type RuntimeInfo,
  type WorkRequest,
} from '@hala/protocol'
import { follow } from './stream.ts'
import { ModelUnavailable, SessionBusy, WorkspaceError } from '@hala/core'
import { ModelSettingsError, type ModelSettingsStore } from './model-settings.ts'
import { FolderPickerError, pickWorkspaceDirectory } from './folder-picker.ts'

function send(res: ServerResponse, code: number, value: unknown) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(value))
}

async function readJson(req: IncomingMessage, allowEmpty = false): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 48 * 1024) throw new Error('请求过大')
    chunks.push(chunk)
  }
  return allowEmpty && !size ? {} : JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

async function runFrom(req: IncomingMessage): Promise<RunRequest> {
  const value = await readJson(req).catch(() => {
    throw new ModelSettingsError('任务格式无效。')
  })
  return promptFrom(value)
}

function promptFrom(value: unknown): RunRequest {
  if (
    !value ||
    typeof value !== 'object' ||
    !('prompt' in value) ||
    typeof value.prompt !== 'string' ||
    !value.prompt.trim() ||
    value.prompt.length > 8000
  )
    throw new ModelSettingsError('请输入 1 至 8000 字的问题')
  return { prompt: value.prompt.trim(), ...modelFrom(value) }
}

function modelFrom(value: Record<string, unknown>) {
  const { model, reasoningEffort } = value
  if (model !== undefined && model !== null && !isModelId(model))
    throw new ModelSettingsError('模型选择无效。')
  if (reasoningEffort !== undefined && (model === null || !isReasoningEffort(reasoningEffort)))
    throw new ModelSettingsError('推理强度无效。')
  return { model, reasoningEffort }
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
}

function workspaceFrom(value: object) {
  if (!('workspaceId' in value) || value.workspaceId === undefined) return
  if (!isId(value.workspaceId)) throw new WorkspaceError('工作区选择无效。')
  return value.workspaceId
}

async function contextFrom(req: IncomingMessage): Promise<ContextPreviewRequest> {
  const value = await readJson(req).catch(() => undefined)
  if (
    !value ||
    typeof value !== 'object' ||
    !('mode' in value) ||
    (value.mode !== 'chat' && value.mode !== 'work') ||
    !('model' in value) ||
    !isModelId(value.model) ||
    !('prompt' in value) ||
    typeof value.prompt !== 'string' ||
    value.prompt.length > 8000
  )
    throw new ModelSettingsError('上下文预览格式无效。')
  const sessionId = 'sessionId' in value ? value.sessionId : undefined
  if (sessionId !== undefined && !isId(sessionId)) throw new ModelSettingsError('会话选择无效。')
  return {
    mode: value.mode,
    model: value.model,
    prompt: value.prompt.trim(),
    sessionId,
    workspaceId: workspaceFrom(value),
  }
}

async function workFrom(req: IncomingMessage): Promise<WorkRequest> {
  const value = await readJson(req).catch(() => undefined)
  if (
    !value ||
    typeof value !== 'object' ||
    !('taskId' in value) ||
    !isId(value.taskId) ||
    !('sourceRunId' in value) ||
    !isId(value.sourceRunId)
  )
    throw new ModelSettingsError('Work 任务格式无效。')
  return { taskId: value.taskId, sourceRunId: value.sourceRunId, ...modelFrom(value) }
}

async function directWorkFrom(req: IncomingMessage): Promise<DirectWorkRequest> {
  const value = await readJson(req).catch(() => undefined)
  if (!value || typeof value !== 'object' || !('taskId' in value) || !isId(value.taskId))
    throw new ModelSettingsError('Work 任务格式无效。')
  return { ...promptFrom(value), taskId: value.taskId, workspaceId: workspaceFrom(value) }
}

export function webServer(
  runtime: Runtime,
  assets: string,
  settings?: ModelSettingsStore,
  chooseDirectory = pickWorkspaceDirectory,
) {
  let pickingWorkspace = false
  const config = (): RuntimeInfo => ({
    profile: runtime.profile,
    model: runtime.modelName,
    modelSettings: settings?.public(),
    workspace: runtime.workspace,
    defaultWorkspaceId: runtime.workspaces?.defaultId,
    workspaces: runtime.workspaces?.list(),
    tools: runtime.tools,
    workTools: runtime.workTools,
  })
  return createServer(async (req, res) => {
    const host = req.headers.host
    const allowed = ['127.0.0.1:' + req.socket.localPort, 'localhost:' + req.socket.localPort]
    if (!host || !allowed.includes(host) || (req.headers.origin && req.headers.origin !== 'http://' + host))
      return send(res, 403, { error: '来源无效' })
    const path = req.url?.split('?')[0] ?? ''
    const method = req.method
    try {
      if (method === 'GET' && path === '/api/config') return send(res, 200, config())
      if (method === 'GET' && path === '/api/tools') {
        const query = new URL(req.url || '/', 'http://localhost').searchParams
        const mode = query.get('mode')
        const sessionId = query.get('sessionId') ?? undefined
        const workspaceId = query.get('workspaceId') ?? undefined
        if (
          (mode !== 'chat' && mode !== 'work') ||
          (sessionId !== undefined && !isId(sessionId)) ||
          (workspaceId !== undefined && !isId(workspaceId))
        )
          return send(res, 400, { error: '工具范围无效。' })
        return send(res, 200, await runtime.availableTools({ mode, sessionId, workspaceId }))
      }
      if (settings && method === 'GET' && path === '/api/model-settings')
        return send(res, 200, settings.public())
      if (settings && method === 'GET' && path === '/api/models')
        return send(res, 200, await settings.catalog())
      if (method === 'GET' && path === '/api/sessions') return send(res, 200, runtime.sessions.list())
      const feed = /^\/api\/sessions\/([a-f0-9-]{36})\/events$/.exec(path)
      if (method === 'GET' && feed) {
        const session = runtime.sessions.get(feed[1])
        if (!session) return send(res, 404, { error: '会话不存在' })
        const after = Number(
          req.headers['last-event-id'] ??
            new URL(req.url || '/', 'http://localhost').searchParams.get('after') ??
            0,
        )
        if (!Number.isSafeInteger(after) || after < 0 || after > session.cursor)
          return send(res, 400, { error: '无效的事件序号' })
        return follow(runtime, feed[1], after, res)
      }
      if (method === 'POST' && req.headers['content-type']?.split(';')[0] !== 'application/json')
        return send(res, 415, { error: '需要 application/json' })
      if (method === 'POST' && path === '/api/context')
        return send(res, 200, await runtime.analyzeContext(await contextFrom(req)))
      if (
        settings &&
        method === 'POST' &&
        (path === '/api/model-settings' || path === '/api/model-settings/test')
      ) {
        const draft = await readJson(req).catch(() => {
          throw new ModelSettingsError('模型设置格式无效。')
        })
        if (path === '/api/model-settings/test') {
          await settings.test(draft)
          return send(res, 200, { ok: true })
        }
        await settings.save(draft)
        return send(res, 200, config())
      }
      if (method === 'POST' && path === '/api/workspaces' && runtime.workspaces) {
        const value = await readJson(req).catch(() => undefined)
        if (
          !value ||
          typeof value !== 'object' ||
          !('directory' in value) ||
          typeof value.directory !== 'string' ||
          !value.directory.trim()
        )
          throw new WorkspaceError('请输入要添加的目录路径。')
        return send(res, 200, await runtime.workspaces.add(value.directory.trim()))
      }
      if (method === 'POST' && path === '/api/workspaces/pick' && runtime.workspaces) {
        const value = await readJson(req, true).catch(() => null)
        if (res.destroyed) return
        if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length)
          throw new WorkspaceError('工作区请求格式无效。')
        if (pickingWorkspace) return send(res, 409, { error: '请先完成已打开的文件夹选择。' })

        const controller = new AbortController()
        const abort = () => controller.abort()
        res.once('close', abort)
        pickingWorkspace = true
        try {
          const directory = await chooseDirectory(controller.signal)
          controller.signal.throwIfAborted()
          const workspace = directory === null ? null : await runtime.workspaces.add(directory)
          if (!controller.signal.aborted) return send(res, 200, workspace)
        } catch (error) {
          if (!controller.signal.aborted) throw error
        } finally {
          pickingWorkspace = false
          res.off('close', abort)
        }
        return
      }
      if (method === 'POST' && path === '/api/sessions') {
        const value = await readJson(req, true).catch(() => undefined)
        if (!value || typeof value !== 'object' || Array.isArray(value))
          throw new WorkspaceError('会话格式无效。')
        return send(res, 201, { id: runtime.createSession(workspaceFrom(value)) })
      }
      if (method === 'POST' && path === '/api/work') {
        const request = await directWorkFrom(req)
        const job = runtime.createWork(request)
        job.done.catch((error) => console.error('Work 记录写入失败', error))
        return send(res, 202, { sessionId: request.taskId, id: job.id })
      }
      const handoff = /^\/api\/sessions\/([a-f0-9-]{36})\/work$/.exec(path)
      if (method === 'POST' && handoff) {
        const request = await workFrom(req)
        const job = runtime.startWork(handoff[1], request)
        job.done.catch((error) => console.error('Work 记录写入失败', error))
        return send(res, 202, { sessionId: request.taskId, id: job.id })
      }
      const match = /^\/api\/sessions\/([a-f0-9-]{36})(?:\/(runs)(?:\/([a-f0-9-]{36})\/cancel)?)?$/.exec(path)
      if (match) {
        const [, id, action, cancelId] = match
        const session = runtime.sessions.get(id)
        if (!session) return send(res, 404, { error: '会话不存在' })
        if (method === 'GET' && !action) return send(res, 200, session)
        if (method === 'POST' && action === 'runs' && !cancelId) {
          const { prompt, model, reasoningEffort } = await runFrom(req)
          const job = runtime.start(id, prompt, model, { reasoningEffort })
          job.done.catch((error) => console.error('会话写入失败', error))
          return send(res, 202, { id: job.id })
        }
        if (method === 'POST' && cancelId) {
          const active = session.runs.find((run) => run.id === cancelId && run.status === 'running')
          if (!active || !runtime.cancel(active.id)) return send(res, 409, { error: '没有可停止的任务' })
          return send(res, 202, { id: active.id })
        }
      }
      if (method === 'GET' && (path === '/' || /^\/assets\/[a-zA-Z0-9_.-]+\.(js|css)$/.test(path))) {
        const file = await readFile(join(assets, path === '/' ? 'index.html' : path.slice(1))).catch(
          () => undefined,
        )
        if (!file) return send(res, 404, { error: '资源不存在，请先运行 pnpm build' })
        const mime = path === '/' ? 'text/html' : path.endsWith('.js') ? 'text/javascript' : 'text/css'
        res.writeHead(200, { 'Content-Type': mime + '; charset=utf-8', 'X-Content-Type-Options': 'nosniff' })
        return res.end(file)
      }
      return send(res, 404, { error: '未找到' })
    } catch (error) {
      if (error instanceof FolderPickerError) return send(res, error.status, { error: error.message })
      if (error instanceof SessionBusy || error instanceof ModelUnavailable)
        return send(res, 409, { error: error.message })
      if (error instanceof ModelSettingsError || error instanceof WorkspaceError)
        return send(res, 400, { error: error.message })
      console.error('请求处理失败', error)
      return send(res, 500, { error: '服务处理失败' })
    }
  })
}
