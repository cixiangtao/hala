import { LocalizedError } from '@hala/protocol'
import type OpenAI from 'openai'
import type { ResponseInput } from 'openai/resources/responses/responses'
import { toResponseInputItems } from 'openai/lib/responses/ResponseInputItems'
import type { Message, ModelService, ReasoningEffort, ToolDescription } from '@hala/core'
import { combineInstructions, contextAnalyzer } from './context.ts'

// Image tokens are estimated separately from the base64 transport encoding.
const highDetailImageTokens = 4096

function serialize(message: Message): ResponseInput {
  switch (message.role) {
    case 'user':
      return [{ role: 'user', content: message.text }]
    case 'assistant':
      return [{ role: 'assistant', phase: 'final_answer', content: message.text }]
    case 'tool': {
      const { id, text, images } = message
      return [
        {
          type: 'function_call_output',
          call_id: id,
          output: images?.length
            ? [
                { type: 'input_text', text },
                ...images.map(({ mimeType, data }) => ({
                  type: 'input_image' as const,
                  image_url: `data:${mimeType};base64,${data}`,
                  detail: 'high' as const,
                })),
              ]
            : text,
        },
      ]
    }
    case 'request': {
      const items: ResponseInput = []
      if (message.text) items.push({ role: 'assistant', phase: 'commentary', content: message.text })
      for (const call of message.calls) {
        items.push({ type: 'function_call', call_id: call.id, name: call.name, arguments: call.args })
      }
      return items
    }
  }
}

const serializeTool = ({ name, description, parameters }: ToolDescription) => ({
  type: 'function' as const,
  strict: false,
  name,
  description,
  parameters,
})

/** Keeps native response items in memory for the tool loop of one run. */
export function responsesModel(
  client: OpenAI,
  model: string,
  instructions: string,
  reasoningEffort?: ReasoningEffort,
): ModelService {
  const nativeBatches = new WeakMap<Extract<Message, { role: 'request' }>['calls'], ResponseInput>()
  return {
    analyzeContext: contextAnalyzer(model, instructions, serialize, serializeTool, highDetailImageTokens),
    async decide(messages, tools, signal, contextInstructions, reportUsage) {
      const input = messages.flatMap((message) =>
        message.role === 'request'
          ? (nativeBatches.get(message.calls) ?? serialize(message))
          : serialize(message),
      )
      const response = await client.responses.create(
        {
          model,
          instructions: combineInstructions(instructions, contextInstructions),
          store: false,
          reasoning: reasoningEffort ? { effort: reasoningEffort } : undefined,
          input,
          tools: tools.length ? tools.map(serializeTool) : undefined,
        },
        { signal, timeout: 300_000 },
      )
      if (response.usage) {
        const { input_tokens, output_tokens, total_tokens, input_tokens_details, output_tokens_details } =
          response.usage
        reportUsage?.({
          input: input_tokens,
          output: output_tokens,
          total: total_tokens,
          cachedInput: input_tokens_details?.cached_tokens ?? undefined,
          reasoningOutput: output_tokens_details?.reasoning_tokens ?? undefined,
        })
      }
      if (response.status !== 'completed') {
        const reason =
          response.incomplete_details?.reason ??
          response.status ??
          ({ code: 'MODEL_UNKNOWN_REASON' } as const)
        throw new LocalizedError({ code: 'MODEL_INCOMPLETE', params: { reason } })
      }
      const calls = response.output
        .filter((item) => item.type === 'function_call')
        .map(({ call_id, name, arguments: args }) => ({ id: call_id, name, args }))
      const text = response.output
        .flatMap((item) => {
          if (item.type !== 'message' || (!calls.length && item.phase === 'commentary')) return []
          return item.content.map((part) => (part.type === 'output_text' ? part.text : part.refusal))
        })
        .join('\n')
      if (calls.length) {
        // The core keeps the call array when budgeting context again before each request.
        nativeBatches.set(calls, toResponseInputItems(response.output))
        return { kind: 'tools', text, calls }
      }
      if (text.trim()) return { kind: 'answer', text }
      throw new LocalizedError({ code: 'MODEL_EMPTY_ANSWER' })
    },
  }
}
