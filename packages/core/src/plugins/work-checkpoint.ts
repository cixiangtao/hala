import { isDeepStrictEqual } from 'node:util'
import { runNotice, type AgentEvent, type Message, type ToolRequest } from '../contracts.ts'

/** A tool request and its dispatch state at the last durable checkpoint. */
export interface PendingTool {
  call: ToolRequest
  started: boolean
  declined?: boolean
}

/** Rebuilds model messages and the unfinished part of the last tool batch from SQLite events. */
export function workCheckpoint(events: readonly AgentEvent[]) {
  const messages: Message[] = []
  const pending = new Map<string, PendingTool>()
  const uncertain: ToolRequest[] = []
  const approvals = new Map<string, string>()
  let requests = 0
  for (const event of events) {
    if (event.kind === 'request') {
      requests++
      messages.push({ role: 'request', calls: event.calls, text: event.text })
      for (const call of event.calls) pending.set(call.id, { call, started: false })
    }
    if (event.kind === 'tool-started') {
      const tool = pending.get(event.callId)
      if (tool) tool.started = true
    }
    if (event.kind === 'approval') approvals.set(event.approval.id, event.approval.callId)
    if (event.kind === 'approval-decision' && !event.allow) {
      const callId = approvals.get(event.approvalId)
      const tool = callId && pending.get(callId)
      if (tool) tool.declined = true
    }
    if (event.kind === 'result') {
      const tool = pending.get(event.id)
      if (tool && event.notice?.code === 'TOOL_OUTCOME_UNKNOWN') uncertain.push(tool.call)
      pending.delete(event.id)
      messages.push({ role: 'tool', id: event.id, text: event.text })
    }
  }
  return { messages, pending: [...pending.values()], uncertain, requests }
}

/** Tells the operator when a dispatched tool must be checked before resuming. */
export function interruptedWork(events: readonly AgentEvent[]) {
  const pending = workCheckpoint(events).pending.find(({ started }) => started)
  return runNotice(
    'paused',
    pending
      ? { code: 'WORK_PAUSED_UNCERTAIN_TOOL', params: { tool: pending.call.name } }
      : { code: 'WORK_PAUSED_INTERRUPTED' },
  )
}

/** Prevents a fresh model call from silently retrying the same ambiguous action. */
export function matchesToolCall(left: ToolRequest, right: ToolRequest) {
  if (left.name !== right.name) return false
  if (left.args === right.args) return true
  try {
    return isDeepStrictEqual(JSON.parse(left.args), JSON.parse(right.args))
  } catch {
    return false
  }
}
