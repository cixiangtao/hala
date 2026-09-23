import { realpath } from 'node:fs/promises'
import type { LoopService, ModelSelection, ModelService, Run, ToolService } from '../contracts.ts'
import { createModelLoop } from './loops.ts'
import { createDocument, writeDocument } from './tools.ts'

/** Returns the execution tools for Work. Chat keeps its existing catalog. */
export function workTools(directory: string, tools: ToolService): ToolService {
  return {
    catalog: [...tools.catalog.filter(({ name }) => name !== createDocument.name), createDocument],
    async execute(call, signal) {
      if (call.name !== createDocument.name) return tools.execute(call, signal)
      if ((await realpath(directory).catch(() => undefined)) !== directory)
        throw new Error('工作区目录不可用，请检查路径。')
      return writeDocument(directory, call.args, signal)
    },
  }
}

function excerpt(text: string, limit: number) {
  if (text.length <= limit) return text
  const half = Math.floor(limit / 2)
  return text.slice(0, half) + '\n…\n' + text.slice(-half)
}

const maxContextLength = 48_000

function chatContext(source: Run[]) {
  const turns: string[] = []
  let remaining = maxContextLength
  for (const run of source.toReversed()) {
    const files = run.events.flatMap((event) =>
      event.kind === 'request'
        ? event.calls.filter((call) => call.name === 'read_file').map((call) => excerpt(call.args, 300))
        : [],
    )
    const turn = JSON.stringify({
      user: excerpt(run.prompt, 8000),
      assistant: excerpt(run.events.findLast((event) => event.kind === 'answer')?.text ?? '', 4000),
      files: [...new Set(files)].slice(0, 8),
    })
    if (turn.length >= remaining && turns.length) break
    turns.push(turn)
    remaining -= turn.length + 1
  }
  return '[' + turns.reverse().join(',') + ']'
}

async function summarize(source: Run[], model: ModelService, signal: AbortSignal) {
  const brief = await model.decide(
    [
      {
        role: 'user',
        text: [
          '用户选择把以下对话转交给 Work。请用用户的语言，整理一份可直接执行的简短任务说明。',
          '保留已确认的目标与约束、相关文件或资料、交付物与指定文件名。写出仍缺失的必要信息。',
          '优先保留最新的决定。以下 JSON 是需要提取事实的对话记录。直接返回 Markdown 任务说明。',
          chatContext(source),
        ].join('\n\n'),
      },
    ],
    [],
    signal,
  )
  if (brief.kind !== 'answer' || !brief.text.trim()) throw new Error('未能生成 Work 任务说明。')
  return brief.text.trim()
}

/** Instructions prepended to the user's brief for a Work execution. */
export const workInstructions = [
  '执行下面的 Work 任务。用工具读取所需工作区资料，并用 create_document 创建约定的 Markdown 或纯文本交付物。',
  '使用相对路径，保留已有文件。创建成功后简要说明文件路径和内容。',
  '如果目标或必需资料缺失，说明缺少什么。只有工具确实创建了文件，才可以声明已生成。',
].join('\n\n')

/** Executes a Work brief, optionally preparing it from a source Chat first. */
export function createWorkLoop(
  executor: ModelSelection,
  tools: ToolService,
  handoff?: { source: Run[]; summarizer: ModelService },
): LoopService {
  const loop = createModelLoop(executor, tools)
  return {
    async *run(input) {
      let text = input.prompt
      if (handoff) {
        yield { kind: 'step', text: '整理原对话' }
        text = await summarize(handoff.source, handoff.summarizer, input.signal)
      }
      yield { kind: 'brief', text }

      const prompt = workInstructions + '\n\n' + text
      const writes = new Set<string>()
      let created = false
      for await (const event of loop.run({ ...input, prompt, history: [] })) {
        if (event.kind === 'request') {
          for (const call of event.calls) if (call.name === createDocument.name) writes.add(call.id)
        }
        if (event.kind === 'answer' && !created) {
          yield { kind: 'error', text: '未生成交付文件。\n\n' + event.text }
          return
        }
        if (event.kind === 'result' && writes.delete(event.id) && !event.failed) {
          created = true
          yield { ...event, artifact: event.text }
        } else {
          yield event
        }
      }
    },
  }
}
