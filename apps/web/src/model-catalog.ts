import type { ModelOption } from '@hala/ui'

// Model aliases offered for Chat Completions with function calling.
export const openAIModels = [
  { id: 'gpt-5.5', label: 'GPT-5.5' },
  { id: 'gpt-5.4', label: 'GPT-5.4' },
  { id: 'gpt-5.4-mini', label: 'GPT-5.4 mini' },
  { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini' },
] as const satisfies readonly ModelOption[]
