export type Profile = 'scripted' | 'model'

export interface ToolRequest {
  id: string
  name: string
  args: string
}
/** Tool request batches keep the exact pairing needed to reconstruct model history. */
export type AgentEvent =
  | { kind: 'step'; text: string }
  | { kind: 'request'; calls: ToolRequest[]; text: string }
  | { kind: 'result'; id: string; text: string; failed: boolean }
  | { kind: 'answer' | 'error' | 'cancelled'; text: string }

export interface Run {
  id: string
  profile: Profile
  prompt: string
  status: 'running' | 'answer' | 'error' | 'cancelled'
  events: AgentEvent[]
}
export interface Session {
  id: string
  cursor: number
  runs: Run[]
}

export interface SessionSummary {
  id: string
  title: string
  count: number
  status: Run['status'] | null
}
export interface RuntimeInfo {
  profile: Profile
  model?: string
  workspace: string
  tools: { name: string; description: string }[]
}
export interface Change {
  sequence: number
  runId: string
  event: AgentEvent | { kind: 'started'; profile: Profile; prompt: string }
}
