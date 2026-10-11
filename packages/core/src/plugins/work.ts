import { realpath } from 'node:fs/promises'
import { LocalizedError, workArtifacts, workBrief, type ModelUsage } from '@hala/protocol'
import type { LoopService, ModelSelection, ModelService, Run, ToolService } from '../contracts.ts'
import { runNotice, transcript } from '../contracts.ts'
import { createModelLoop } from './loops.ts'
import { createDocument, editFile, editTextFile, writeDocument } from './documents.ts'

const documentTools = [
  { definition: createDocument, execute: writeDocument },
  { definition: editFile, execute: editTextFile },
]
const documentTool = (name: string) => documentTools.find(({ definition }) => definition.name === name)

/** Adds document writes to the read tools for the bound Work workspace. */
export function workTools(directory: string, tools: ToolService): ToolService {
  return {
    catalog: [
      ...tools.catalog.filter(({ name }) => !documentTool(name)),
      ...documentTools.map(({ definition }) => definition),
    ],
    async execute(call, signal, reportChange) {
      const tool = documentTool(call.name)
      if (!tool) return tools.execute(call, signal, reportChange)
      if ((await realpath(directory).catch(() => undefined)) !== directory)
        throw new LocalizedError({ code: 'WORKSPACE_DIRECTORY_UNAVAILABLE' })
      return tool.execute(directory, call.args, signal, reportChange)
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

async function summarize(
  source: Run[],
  model: ModelService,
  signal: AbortSignal,
  reportUsage: (value: ModelUsage) => void,
) {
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
    undefined,
    reportUsage,
  )
  if (brief.kind !== 'answer' || !brief.text.trim()) throw new LocalizedError({ code: 'WORK_BRIEF_FAILED' })
  return brief.text.trim()
}

const deliveryInstructions = [
  '按需要查看工作区资料。用户要求新建或另存 UTF-8 文本文件（包括 SVG、HTML、源码和配置）时，用 create_document 按指定格式保存。',
  '用户要求修改现有文本文件时，先读取目标，再用 edit_file 精确替换原文。',
  '使用相对路径。只报告工具确认写入成功的文件路径。',
  '可以直接回答问题。资料或要求缺失时，先向用户确认具体缺少的信息。',
]

/** Instructions prepended to the initial Work brief. */
export const workInstructions = ['按下面的任务说明推进 Work。', ...deliveryInstructions].join('\n\n')

/** Replays completed turns and keeps confirmed artifacts from every Work turn. */
export function workContinuation(runs: Run[]) {
  const first = runs[0]
  const brief = first && workBrief(first)
  const taskInfo = {
    brief: first?.status === 'answer' && brief === first.prompt ? undefined : brief,
    artifacts: workArtifacts(runs),
  }
  return {
    history: transcript(runs),
    instructions: [
      '继续当前 Work 任务。以用户的最新要求为准，参考之前的对话和交付文件。',
      ...deliveryInstructions,
      '以下 JSON 是原任务的参考资料。\n' + JSON.stringify(taskInfo),
      '用户的追加内容如下。',
    ].join('\n\n'),
  }
}

type WorkPreparation =
  | { kind: 'handoff'; source: Run[]; summarizer: ModelSelection }
  | { kind: 'continue'; instructions: string }

/** Executes a new Work brief or a follow-up in the same task. */
export function createWorkLoop(
  executor: ModelSelection,
  tools: ToolService,
  preparation?: WorkPreparation,
): LoopService {
  const loop = createModelLoop(executor, tools)
  return {
    async *run(input) {
      let text = input.prompt
      if (preparation?.kind === 'handoff') {
        yield runNotice('step', { code: 'WORK_PREPARE' })
        const { service, name } = preparation.summarizer
        let usage: ModelUsage | undefined
        try {
          text = await summarize(preparation.source, service, input.signal, (value) => (usage = value))
        } finally {
          if (usage) yield { kind: 'usage', text: '', phase: 'handoff', request: 1, model: name, usage }
        }
      }
      if (preparation?.kind !== 'continue') yield { kind: 'brief', text }

      const instructions = preparation?.kind === 'continue' ? preparation.instructions : workInstructions
      const prompt = instructions + '\n\n' + text
      const writes = new Set<string>()
      let saved = false
      let failedWrite = false
      for await (const event of loop.run({ ...input, prompt })) {
        if (event.kind === 'request') {
          for (const call of event.calls) if (documentTool(call.name)) writes.add(call.id)
        }
        if (event.kind === 'answer' && failedWrite && !saved) {
          yield runNotice('error', { code: 'WORK_WRITE_FAILED', params: { detail: event.text } })
          return
        }
        if (event.kind === 'result' && writes.delete(event.id)) {
          if (!event.failed) {
            saved = true
            yield { ...event, artifact: event.change?.path ?? event.text }
            continue
          }
          failedWrite = true
        }
        yield event
      }
    },
  }
}
