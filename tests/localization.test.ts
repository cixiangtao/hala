import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { test } from 'vitest'
import { createRuntime } from '@lohu/core'
import { messageText, preferredLocale, requestLocale, type Session, type ToolSummary } from '@lohu/protocol'
import { webServer } from '@lohu/server'

test('negotiates locale aliases, quality values, and the default', () => {
  assert.equal(preferredLocale(['fr-FR', 'en-GB']), 'en')
  assert.equal(preferredLocale(['zh-Hans-CN', 'en']), 'zh-CN')
  assert.equal(preferredLocale(['fr']), 'zh-CN')
  assert.equal(requestLocale('fr-FR,en-GB;q=0.8,zh-CN;q=0.6'), 'en')
  assert.equal(requestLocale('en;q=0.1,zh;q=0.9'), 'zh-CN')
  assert.equal(requestLocale('en;q=0,fr'), 'zh-CN')
  assert.equal(requestLocale(undefined), 'zh-CN')
})

test('uses the shared Token scale in localized budget notices and distinguishes close counts', () => {
  const notice = { code: 'MODEL_CONTEXT_BUDGET', params: { estimated: 1_050_000, limit: 96_000 } } as const
  assert.match(messageText(notice, 'zh-CN'), /1\.05M Token.*96K Token/)
  assert.match(messageText(notice, 'en'), /1\.05M tokens.*96K tokens/)
  assert.match(
    messageText({ ...notice, params: { estimated: 96_001, limit: 96_000 } }),
    /96,001 Token.*96,000 Token/,
  )
})

test('localizes API errors, tool descriptions, and persisted events per request', async ({
  onTestFinished,
}) => {
  const directory = fileURLToPath(new URL('../examples/notes/', import.meta.url))
  const runtime = await createRuntime({ directory, database: ':memory:', profile: 'scripted' })
  const sessionId = runtime.createSession()
  const prompt = '读取不存在的文件'
  await runtime.start(sessionId, prompt).done
  const server = webServer(runtime, directory, undefined, async (_signal, locale) => {
    assert.equal(locale, 'en')
    return null
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  onTestFinished(async () => {
    server.close()
    await once(server, 'close')
    await runtime.close()
  })
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/'
  const key = { 'Content-Type': 'application/json', 'Accept-Language': 'en-GB' }
  const post = (path: string, body: unknown, language = key['Accept-Language']) =>
    fetch(base + path, {
      method: 'POST',
      headers: { ...key, 'Accept-Language': language },
      body: JSON.stringify(body),
    })

  const invalidPrompt = await post('sessions/' + sessionId + '/runs', { prompt: '' })
  assert.equal(invalidPrompt.status, 400)
  assert.equal(invalidPrompt.headers.get('content-language'), 'en')
  assert.equal(invalidPrompt.headers.get('vary'), 'Accept-Language')
  assert.deepEqual(await invalidPrompt.json(), {
    code: 'INVALID_PROMPT',
    params: { min: 1, max: 8000 },
    error: 'Enter a prompt with 1 to 8000 characters.',
  })
  const invalidWorkspace = await post('workspaces', { directory: '/dev/null' }, 'zh-Hans')
  assert.equal(invalidWorkspace.headers.get('content-language'), 'zh-CN')
  assert.deepEqual(await invalidWorkspace.json(), {
    code: 'WORKSPACE_PATH_INVALID',
    error: '无法打开此目录，请检查路径和访问权限。',
  })
  assert.equal(await (await post('workspaces/pick', {})).json(), null)

  const tools = await fetch(base + 'tools?mode=chat', { headers: key })
  const descriptions = (await tools.json()) as ToolSummary[]
  assert.match(descriptions.find(({ name }) => name === 'list_files')!.description, /List files/)
  const route = base + 'sessions/' + sessionId
  const english = (await (await fetch(route, { headers: key })).json()) as Session
  assert.equal(english.runs[0].prompt, prompt)
  const last = english.runs[0].events.at(-1)
  assert.equal(last?.text, 'Tool error: The requested path was not found.')
  assert.equal(last?.notice?.code, 'TOOL_FAILURE')
  const chinese = (await (await fetch(route)).json()) as Session
  assert.equal(chinese.runs[0].events.at(-1)?.text, '工具错误：找不到指定路径')

  const response = await fetch(route + '/events', { headers: key, signal: AbortSignal.timeout(3000) })
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  try {
    let events = ''
    while (!events.includes('Tool error: The requested path was not found.')) {
      const chunk = await reader.read()
      assert.equal(chunk.done, false)
      events += chunk.value
    }
    assert.match(events, /"code":"TOOL_FAILURE"/)
  } finally {
    await reader.cancel()
  }
})
