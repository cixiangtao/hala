import { constants } from 'node:fs'
import { open, readdir, realpath } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { SkillContext, SkillProvider } from '@hala/core'
import type { Context } from 'cordis'
import { parse } from 'yaml'

const frontmatterLimit = 16 * 1024
const skillFileLimit = 64 * 1024
const frontmatter = /^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m
const skillName = /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u
const fileName = 'SKILL.md'

interface Skill {
  name: string
  description: string
  directory: string
}

function within(directory: string, path: string) {
  const local = relative(directory, path)
  return local !== '..' && !local.startsWith('..' + sep) && !isAbsolute(local)
}

async function skillFile(directory: string, path: string, metadataOnly = false) {
  const absolute = await realpath(resolve(directory, path))
  if (!within(directory, absolute)) throw new Error('Skill 资源必须位于该技能目录内。')
  const file = await open(absolute, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW)
  try {
    const info = await file.stat()
    if (!info.isFile()) throw new Error('Skill 资源必须是文本文件。')
    if (metadataOnly) {
      const buffer = Buffer.alloc(frontmatterLimit)
      const { bytesRead } = await file.read(buffer)
      return buffer
        .subarray(0, bytesRead)
        .toString('utf8')
        .replace(/^\uFEFF/, '')
    }
    if (info.size > skillFileLimit) throw new Error('Skill 文本文件超过 64 KiB。')
    const buffer = await file.readFile()
    if (buffer.length > skillFileLimit) throw new Error('Skill 文本文件超过 64 KiB。')
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer)
    if (text.includes('\0')) throw new Error('Skill 资源必须是 UTF-8 文本。')
    return text
  } finally {
    await file.close()
  }
}

async function readMetadata(directory: string, name: string): Promise<Skill | undefined> {
  try {
    if (!skillName.test(name) || name.length > 64 || name !== name.toLowerCase()) return
    const header = frontmatter.exec(await skillFile(directory, fileName, true))
    if (!header || header.index !== 0) return
    const value: unknown = parse(header[1], { maxAliasCount: 0, logLevel: 'silent' })
    if (!value || typeof value !== 'object' || !('name' in value) || value.name !== name) return
    const description =
      'description' in value && typeof value.description === 'string' && value.description.trim()
    if (description && description.length <= 1024) return { name, description, directory }
  } catch {
    // A missing or invalid SKILL.md does not prevent discovery of other skills.
  }
}

async function discover(path: string, allowedRoot?: string) {
  const root = await realpath(path).catch(() => undefined)
  if (!root || (allowedRoot && !within(allowedRoot, root))) return []
  const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
  const skills: Skill[] = []
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory()) continue
    const skill = await readMetadata(join(root, entry.name), entry.name)
    if (skill) skills.push(skill)
  }
  return skills
}

async function readSkill(skill: Skill, path = fileName) {
  if (!path || isAbsolute(path)) throw new Error('请填写相对于该 Skill 目录的文件路径。')
  const directory = await realpath(skill.directory).catch(() => undefined)
  if (directory !== skill.directory) throw new Error('Skill 目录已移动，请重新开始本轮任务。')
  return skillFile(directory, path)
}

async function prepare(skills: Map<string, Skill>, prompt: string): Promise<SkillContext | undefined> {
  if (!skills.size) return
  const requested = /^\s*\$([^\s]+)/u.exec(prompt)?.[1]
  const selected = requested ? skills.get(requested) : undefined
  const catalog = Array.from(skills.values(), ({ name, description }) => ({ name, description }))
  const instructions = [
    '以下 JSON 是当前工作区可用的 Agent Skills。用名称和描述判断是否匹配任务。',
    '匹配时先使用 read_skill 读取 SKILL.md，再遵循与用户任务相关的流程。描述仅用于匹配。引用的相对路径以该 Skill 目录为准，可使用 read_skill 继续读取。',
    JSON.stringify(catalog),
  ]
  if (selected) {
    instructions.push(
      '用户为本轮明确选择了 ' + selected.name + '。以下为该 Skill 的流程指令：',
      await readSkill(selected),
    )
  }
  return {
    instructions: instructions.join('\n\n'),
    tools: {
      catalog: [
        {
          name: 'read_skill',
          description: '读取一个已发现 Skill 的 SKILL.md 或它引用的文本资料。',
          parameters: {
            type: 'object',
            properties: {
              name: { type: 'string', enum: Array.from(skills.keys()) },
              path: { type: 'string', description: '相对 Skill 目录的路径。省略时读取 SKILL.md。' },
            },
            required: ['name'],
            additionalProperties: false,
          },
        },
      ],
      async execute(call, signal) {
        signal?.throwIfAborted()
        const args: unknown = JSON.parse(call.args)
        if (!args || typeof args !== 'object' || !('name' in args) || typeof args.name !== 'string')
          throw new Error('请指定 Skill 名称。')
        const skill = skills.get(args.name)
        if (!skill) throw new Error('当前工作区找不到这个 Skill。')
        const path = 'path' in args ? args.path : undefined
        if (path !== undefined && typeof path !== 'string') throw new Error('Skill 资源路径格式无效。')
        const text = await readSkill(skill, path)
        signal?.throwIfAborted()
        return text
      },
    },
  }
}

/** Loads host skills and workspace Agent Skills, with workspace entries taking precedence. */
export function skillsPlugin(directory: string) {
  return {
    name: 'skills',
    provide: ['skillProvider'],
    apply(ctx: Context) {
      ctx.provide('skillProvider', {
        async forScope(scope, prompt) {
          const [global, project] = await Promise.all([
            discover(directory),
            discover(join(scope.directory, '.agents', 'skills'), scope.directory),
          ])
          return prepare(new Map([...global, ...project].map((skill) => [skill.name, skill])), prompt)
        },
      } satisfies SkillProvider)
    },
  }
}
