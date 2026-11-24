import type { Context } from 'cordis'
import {
  LocalizedError,
  messageText,
  type MessageReference,
  type ModelUsage,
  type WorkFileChange,
} from '@hala/protocol'
import { runNotice, service, ToolOutcomeUnknown, toolImageLimits } from '../contracts.ts'
import type {
  AgentEvent,
  LoopService,
  LoopInput,
  Message,
  ModelSelection,
  ToolImage,
  ToolRequest,
  ToolService,
} from '../contracts.ts'
import { contextOverflow, prepareContext } from './context.ts'
import { matchesToolCall, type PendingTool, type workCheckpoint } from './work-checkpoint.ts'

const requestsPerSegment = 8

interface ToolExecution {
  event: Extract<AgentEvent, { kind: 'result' }>
  images?: ToolImage[]
}

/** Keeps recent screenshots available for verification without growing the request on every capture. */
function retainToolImages(messages: Message[]) {
  let remaining = toolImageLimits.base64Length
  let slots = toolImageLimits.count
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]
    if (message?.role !== 'tool' || !message.images?.length) continue
    const images = message.images.filter(({ data }) => {
      if (slots === 0 || data.length > remaining) return false
      remaining -= data.length
      slots--
      return true
    })
    if (images.length !== message.images.length) messages[index] = { ...message, images }
  }
}

async function* execute(
  tools: ToolService,
  call: ToolRequest,
  signal: AbortSignal,
  authorize?: LoopInput['authorize'],
  recordStart = false,
): AsyncGenerator<AgentEvent, ToolExecution> {
  try {
    if (authorize) {
      const target = tools.approval?.(call)
      if (target && !(await authorize(call, target))) throw new LocalizedError({ code: 'TOOL_DECLINED' })
    }
    if (recordStart) yield { kind: 'tool-started', callId: call.id, text: '' }
    signal.throwIfAborted()
    let change: WorkFileChange | undefined
    let images: ToolImage[] | undefined
    const text = await tools.execute(
      call,
      signal,
      (value) => (change = value),
      (value) => (images = value),
    )
    return { event: { kind: 'result', id: call.id, text, failed: false, change }, images }
  } catch (error) {
    signal.throwIfAborted()
    if (recordStart && error instanceof ToolOutcomeUnknown) throw error
    const detail =
      error instanceof LocalizedError && error.notice
        ? error.notice
        : error instanceof Error
          ? error.message
          : ({ code: 'TOOL_EXECUTION_FAILED' } as const)
    const notice: MessageReference = { code: 'TOOL_FAILURE', params: { detail } }
    return { event: { kind: 'result', id: call.id, text: messageText(notice), notice, failed: true } }
  }
}

/** Binds a model to the complete tool-call loop for a single run. */
export function createModelLoop(
  { service: model, name, reasoningEffort }: ModelSelection,
  tools: ToolService,
  {
    resumable = false,
    checkpoint,
  }: { resumable?: boolean; checkpoint?: ReturnType<typeof workCheckpoint> } = {},
): LoopService {
  return {
    async *run({ prompt, history, signal, contextInstructions, authorize }) {
      const active: Message[] = [...(checkpoint?.messages ?? [])]
      const uncertain = [...(checkpoint?.uncertain ?? [])]
      async function* runCalls(calls: PendingTool[]) {
        for (const { call, started, declined } of calls) {
          signal.throwIfAborted()
          const skip = started || uncertain.some((previous) => matchesToolCall(previous, call))
          let execution: ToolExecution
          if (skip || declined) {
            if (started) uncertain.push(call)
            const notice: MessageReference = { code: skip ? 'TOOL_OUTCOME_UNKNOWN' : 'TOOL_DECLINED' }
            execution = {
              event: { kind: 'result', id: call.id, text: messageText(notice), notice, failed: true },
            }
          } else execution = yield* execute(tools, call, signal, authorize, resumable)
          const { event, images } = execution
          active.push({ role: 'tool', id: call.id, text: event.text, ...(images?.length && { images }) })
          if (images?.length) retainToolImages(active)
          yield event
        }
      }
      if (checkpoint?.pending.length) yield* runCalls(checkpoint.pending)
      const previousRequests = checkpoint?.requests ?? 0
      for (let offset = 1; offset <= requestsPerSegment; offset++) {
        const step = previousRequests + offset
        signal.throwIfAborted()
        const { messages, budget } = prepareContext(
          model,
          { history, prompt, tools: tools.catalog, taskInstructions: contextInstructions },
          active,
        )
        const overflow = contextOverflow(budget)
        if (overflow || budget.summarizedTurns || budget.omittedTurns || budget.clippedToolResults) {
          yield { kind: 'context', text: '', request: step, budget }
        }
        if (overflow) {
          yield runNotice('error', overflow)
          return
        }
        const params = { step, model: step === 1 && name ? ' · ' + name : '' }
        yield runNotice(
          'step',
          step === 1 && reasoningEffort
            ? { code: 'MODEL_REQUEST_WITH_REASONING', params: { ...params, effort: reasoningEffort } }
            : { code: 'MODEL_REQUEST', params },
        )
        let usage: ModelUsage | undefined
        let decision
        try {
          decision = await model.decide(
            messages,
            tools.catalog,
            signal,
            contextInstructions,
            (value) => (usage = value),
          )
        } finally {
          if (usage) yield { kind: 'usage', text: '', phase: 'run', request: step, model: name, usage }
        }
        signal.throwIfAborted()
        if (decision.kind === 'answer') {
          yield decision
          return
        }
        const batch = { kind: 'request' as const, calls: decision.calls, text: decision.text }
        yield batch
        active.push({ role: 'request', calls: batch.calls, text: batch.text })
        yield* runCalls(decision.calls.map((call) => ({ call, started: false })))
      }
      yield resumable
        ? runNotice('paused', { code: 'WORK_PAUSED_LIMIT' })
        : runNotice('error', { code: 'MODEL_REQUEST_LIMIT' })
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
        yield runNotice('step', { code: 'SEARCH_WORKSPACE' })
        yield { kind: 'request', calls: [call], text: '' }
        const { event: result } = yield* execute(tools, call, signal)
        yield result
        yield { kind: result.failed ? 'error' : 'answer', text: result.text, notice: result.notice }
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
          yield runNotice('answer', { code: 'SCRIPTED_HELP' })
          return
        }
      }
      let evidence = ''
      for (const item of steps) {
        signal.throwIfAborted()
        yield runNotice('step', {
          code: item.name === 'list_files' ? 'CHECK_EXAMPLE_DIRECTORY' : 'READ_SELECTED_FILE',
        })
        const call = { id: crypto.randomUUID(), name: item.name, args: JSON.stringify({ path: item.path }) }
        yield { kind: 'request', calls: [call], text: '' }
        const { event: result } = yield* execute(tools, call, signal)
        yield result
        if (result.failed) {
          yield { kind: 'error', text: result.text, notice: result.notice }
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
