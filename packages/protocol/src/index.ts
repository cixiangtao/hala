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
  modelSettings?: ModelSettings
  workspace: string
  tools: { name: string; description: string }[]
}

/** Public settings for the workbench. The stored API key is represented by its presence. */
export interface ModelSettings {
  provider: 'openai'
  hasApiKey: boolean
}

/** A blank or omitted key keeps the server's last saved key. */
export interface ModelSettingsUpdate {
  apiKey?: string
}

export interface ModelCatalog {
  configured: boolean
  models: string[]
}

/** An explicit null selects the local loop. An omitted ID uses the runtime default. */
export interface RunRequest {
  prompt: string
  model?: string | null
}

/** The model ID syntax accepted by the run API, including OpenAI fine-tuned IDs. */
export function isModelId(value: unknown): value is string {
  return typeof value === 'string' && /^[\w.:-]{1,200}$/.test(value)
}

export interface Change {
  sequence: number
  runId: string
  event: AgentEvent | { kind: 'started'; profile: Profile; prompt: string }
}
