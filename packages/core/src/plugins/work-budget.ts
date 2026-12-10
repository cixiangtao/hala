import type { MessageReference } from '@lohu/protocol'

/** Per-segment limits for a Work run. An explicit resume grants a new allowance. */
export interface WorkExecutionLimits {
  /** Cumulative input and output tokens. Used for model calls, including preparation. */
  maxTokens: number
  /** Milliseconds spent executing model and tool calls. Operator approval time is excluded. */
  maxActiveMs: number
}

const defaults: WorkExecutionLimits = { maxTokens: 1_000_000, maxActiveMs: 30 * 60_000 }

export function resolveWorkLimits(limits?: Partial<WorkExecutionLimits>): WorkExecutionLimits {
  const maxTokens = limits?.maxTokens ?? defaults.maxTokens
  const maxActiveMs = limits?.maxActiveMs ?? defaults.maxActiveMs
  if (![maxTokens, maxActiveMs].every((limit) => Number.isSafeInteger(limit) && limit > 0))
    throw new RangeError('Work limits must be positive safe integers')
  return { maxTokens, maxActiveMs }
}

/** Measures resource use at safe boundaries without interrupting a dispatched tool. */
export function createWorkBudget({ maxTokens, maxActiveMs }: WorkExecutionLimits) {
  let tokens = 0
  let activeMs = 0
  return {
    async measure<T>(execute: () => Promise<T>) {
      const started = performance.now()
      try {
        return await execute()
      } finally {
        activeMs += performance.now() - started
      }
    },
    addTokens(estimatedInput: number, usage?: number, output?: unknown) {
      tokens +=
        usage && Number.isFinite(usage) && usage > 0
          ? usage
          : Math.max(1, estimatedInput + Buffer.byteLength(JSON.stringify(output ?? '')))
    },
    pauseReason(): MessageReference | undefined {
      if (tokens >= maxTokens)
        return { code: 'WORK_PAUSED_TOKEN_BUDGET', params: { tokens, limit: maxTokens } }
      if (activeMs >= maxActiveMs) return { code: 'WORK_PAUSED_TIME_BUDGET' }
    },
  }
}

export type WorkBudget = ReturnType<typeof createWorkBudget>
