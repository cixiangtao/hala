export { createRuntime, type Runtime, type RuntimeConfig } from './runtime.ts'
export { ModelUnavailable, SessionBusy, WorkspaceError } from './contracts.ts'
export type { AgentEvent, ModelRunOptions, ReasoningEffort } from '@hala/protocol'

export {
  service,
  type LoopService,
  type LoopInput,
  type ModelService,
  type ModelProvider,
  type ModelSelection,
  type ToolService,
  type SessionStore,
  type Decision,
  type Message,
} from './contracts.ts'
