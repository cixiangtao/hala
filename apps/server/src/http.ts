import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Runtime } from '@hala/core'
import { isModelId, isReasoningEffort, type RunRequest, type RuntimeInfo } from '@hala/protocol'
import { follow } from './stream.ts'
import { ModelUnavailable, SessionBusy } from '@hala/core'
import { ModelSettingsError, type ModelSettingsStore } from './model-settings.ts'

function send(res: ServerResponse, code: number, value: unknown) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(value))
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 48 * 1024) throw new Error('请求过大')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

async function runFrom(req: IncomingMessage): Promise<RunRequest> {
  const value = await readJson(req).catch(() => {
    throw new ModelSettingsError('任务格式无效。')
  })
  if (
    !value ||
    typeof value !== 'object' ||
    !('prompt' in value) ||
    typeof value.prompt !== 'string' ||
    !value.prompt.trim() ||
    value.prompt.length > 8000
  )
    throw new ModelSettingsError('请输入 1 至 8000 字的问题')
  const model = 'model' in value ? value.model : undefined
  if (model !== undefined && model !== null && !isModelId(model))
    throw new ModelSettingsError('模型选择无效。')
  const reasoningEffort = 'reasoningEffort' in value ? value.reasoningEffort : undefined
  if (reasoningEffort !== undefined && (model === null || !isReasoningEffort(reasoningEffort)))
    throw new ModelSettingsError('推理强度无效。')
  return { prompt: value.prompt.trim(), model, reasoningEffort }
}

export function webServer(runtime: Runtime, assets: string, settings?: ModelSettingsStore) {
  const config = (): RuntimeInfo => ({
    profile: runtime.profile,
    model: runtime.modelName,
    modelSettings: settings?.public(),
    workspace: runtime.workspace,
    tools: runtime.tools,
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
      if (method === 'POST' && path === '/api/sessions')
        return send(res, 201, { id: runtime.sessions.create() })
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
      if (error instanceof SessionBusy || error instanceof ModelUnavailable)
        return send(res, 409, { error: error.message })
      if (error instanceof ModelSettingsError) return send(res, 400, { error: error.message })
      console.error('请求处理失败', error)
      return send(res, 500, { error: '服务处理失败' })
    }
  })
}
