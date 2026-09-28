import type { Context } from 'cordis'
import { service } from '../contracts.ts'
import type {
  AgentEvent,
  LoopService,
  Message,
  ModelSelection,
  ToolRequest,
  ToolService,
} from '../contracts.ts'

async function execute(
  tools: ToolService,
  call: ToolRequest,
  signal: AbortSignal,
): Promise<Extract<AgentEvent, { kind: 'result' }>> {
  try {
    return { kind: 'result', id: call.id, text: await tools.execute(call, signal), failed: false }
  } catch (error) {
    return {
      kind: 'result',
      id: call.id,
      text: '工具错误：' + (error instanceof Error ? error.message : '执行失败'),
      failed: true,
    }
  }
}

/** Binds a model to the complete tool-call loop for a single run. */
export function createModelLoop(
  { service: model, name, reasoningEffort }: ModelSelection,
  tools: ToolService,
): LoopService {
  const modelDetails = [name, reasoningEffort && '推理 ' + reasoningEffort].filter(Boolean).join(' · ')
  return {
    async *run({ prompt, history, signal, contextInstructions }) {
      const messages: Message[] = [...history, { role: 'user', text: prompt }]
      for (let step = 1; step <= 8; step++) {
        signal.throwIfAborted()
        yield {
          kind: 'step',
          text: '模型请求 ' + step + (step === 1 && modelDetails ? ' · ' + modelDetails : ''),
        }
        const decision = await model.decide(messages, tools.catalog, signal, contextInstructions)
        signal.throwIfAborted()
        if (decision.kind === 'answer') {
          yield decision
          return
        }
        const batch = { kind: 'request' as const, calls: decision.calls, text: decision.text }
        yield batch
        messages.push({ role: 'request', calls: batch.calls, text: batch.text })
        for (const call of decision.calls) {
          signal.throwIfAborted()
          const result = await execute(tools, call, signal)
          messages.push({ role: 'tool', id: call.id, text: result.text })
          yield result
        }
      }
      yield { kind: 'error', text: '已达到八次模型请求上限' }
    },
  }
}

/** Runs the built-in examples using the current session's tools. */
export function createScriptedLoop(tools: ToolService): LoopService {
  return {
    async *run({ prompt, signal }) {
      const query = /^(?:搜索|查找|search)\s*[:：]?\s*(.+)/i.exec(prompt)?.[1]?.trim()
      if (query) {
        const call = {
          id: crypto.randomUUID(),
          name: 'search_text',
          args: JSON.stringify({ path: '.', query }),
        }
        yield { kind: 'step', text: '搜索工作区' }
        yield { kind: 'request', calls: [call], text: '' }
        const result = await execute(tools, call, signal)
        yield result
        yield { kind: result.failed ? 'error' : 'answer', text: result.text }
        return
      }
      let file = 'README.md'
      if (/不存在|missing/i.test(prompt)) file = 'missing.md'
      const steps = [
        { name: 'list_files', path: '.' },
        { name: 'read_file', path: file },
      ]
      if (!/启动|运行|start|不存在|missing/i.test(prompt)) {
        if (/列出|目录|list/i.test(prompt)) steps.pop()
        else {
          yield {
            kind: 'answer',
            text: '固定脚本支持启动说明、列出目录、搜索关键词和读取不存在的文件。自由提问请使用模型循环。',
          }
          return
        }
      }
      let evidence = ''
      for (const item of steps) {
        signal.throwIfAborted()
        yield { kind: 'step', text: item.name === 'list_files' ? '检查示例目录' : '读取指定文件' }
        const call = { id: crypto.randomUUID(), name: item.name, args: JSON.stringify({ path: item.path }) }
        yield { kind: 'request', calls: [call], text: '' }
        const result = await execute(tools, call, signal)
        yield result
        if (result.failed) {
          yield { kind: 'error', text: result.text }
          return
        }
        evidence = result.text
      }
      const answer = steps.length === 1 ? evidence : evidence.split('## 启动方式')[1]?.trim() || evidence
      yield { kind: 'answer', text: answer }
    },
  }
}

export const scriptedLoop = {
  name: 'scripted-test-loop',
  inject: ['tools'],
  provide: ['loop'],
  apply(ctx: Context) {
    ctx.provide('loop', createScriptedLoop(service(ctx, 'tools')))
  },
}
