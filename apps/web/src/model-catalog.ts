import type { ModelOption } from '@hala/ui'
import type { ReasoningEffort } from '@hala/protocol'

const standard = ['low', 'medium', 'high', 'xhigh', 'max'] as const satisfies readonly ReasoningEffort[]
const withNone = ['none', ...standard] as const satisfies readonly ReasoningEffort[]

// Capability source: https://developers.openai.com/api/docs/models
export const openAIModels: readonly (ModelOption & { reasoningEfforts: readonly ReasoningEffort[] })[] = [
  {
    id: 'gpt-6.2-astra',
    label: 'GPT-6.2 Astra',
    description: '复杂推理与代码分析',
    reasoningEfforts: standard,
  },
  {
    id: 'gpt-6.2-sol',
    label: 'GPT-6.2 Sol',
    description: '日常任务，兼顾能力与成本',
    reasoningEfforts: standard,
  },
  {
    id: 'gpt-6.1-terra',
    label: 'GPT-6.1 Terra',
    description: '快速响应与交互任务',
    reasoningEfforts: withNone,
  },
  {
    id: 'gpt-6-luna',
    label: 'GPT-6 Luna',
    description: '低成本的高频任务',
    reasoningEfforts: withNone,
  },
]
