export { createRuntime, type Runtime, type RuntimeConfig } from './runtime.ts'
export { ModelUnavailable, SessionBusy, ToolOutcomeUnknown, WorkspaceError } from './contracts.ts'
export type { AgentEvent, ContextAnalysis, ModelRunOptions, ReasoningEffort } from '@hala/protocol'
export type { Mode } from '@hala/protocol'
export type { WorkExecutionLimits } from './plugins/work-budget.ts'

export {
  service,
  selectToolImages,
  toolImageLimits,
  type LoopService,
  type LoopInput,
  type ModelService,
  type ModelContextInput,
  type ModelProvider,
  type ModelSelection,
  type ToolService,
  type ToolDescription,
  type ToolImage,
  type ToolProvider,
  type ToolScope,
  type SkillContext,
  type SkillProvider,
  type SessionStore,
  type Decision,
  type Message,
} from './contracts.ts'
