import { messageText, type MessageReference, type ToolApproval } from '@hala/protocol'
import type { SessionStore, ToolRequest } from './contracts.ts'

/** Resolves one-time decisions in the process that owns the suspended tool call. */
export function createToolApprovals(sessions: SessionStore) {
  const pending = new Map<string, { session: string; deciding?: boolean; decide: (allow: boolean) => void }>()
  return {
    request(
      session: string,
      run: string,
      call: ToolRequest,
      target: ToolApproval['target'],
      signal: AbortSignal,
    ) {
      signal.throwIfAborted()
      const approval: ToolApproval = { id: crypto.randomUUID(), callId: call.id, target }
      return new Promise<boolean>((resolve, reject) => {
        function clear() {
          pending.delete(approval.id)
          signal.removeEventListener('abort', abort)
        }
        function abort() {
          clear()
          reject(signal.reason)
        }
        pending.set(approval.id, {
          session,
          decide(allow) {
            const notice: MessageReference = { code: allow ? 'TOOL_APPROVED' : 'TOOL_DECLINED' }
            sessions.append(run, {
              kind: 'approval-decision',
              approvalId: approval.id,
              allow,
              text: messageText(notice),
              notice,
            })
            clear()
            resolve(allow)
          },
        })
        signal.addEventListener('abort', abort, { once: true })
        const notice: MessageReference = { code: 'TOOL_APPROVAL_REQUESTED' }
        try {
          sessions.append(run, { kind: 'approval', approval, text: messageText(notice), notice })
        } catch (error) {
          clear()
          reject(error)
        }
      })
    },
    decide(session: string, id: string, allow: boolean) {
      const approval = pending.get(id)
      if (!approval || approval.session !== session || approval.deciding) return false
      approval.deciding = true
      try {
        approval.decide(allow)
        return true
      } finally {
        approval.deciding = false
      }
    },
  }
}
