import { constants, type BigIntStats } from 'node:fs'
import { access, chmod, link, lstat, mkdtemp, open, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import type { ToolDescription } from '../contracts.ts'
import { visibleWorkspaceEntry } from './tools.ts'

const documentLimit = 256 * 1024
const documentLimitMessage = '文本文件不能超过 256 KiB'
const pathProperty = { type: 'string', description: '工作区内的相对文件路径，例如 docs/guide.md' }

function hasNonTextControls(text: string) {
  for (const character of text) {
    if (character < '\t' || (character > '\r' && character < ' ') || character === '\u007f') return true
  }
  return false
}

export const createDocument: ToolDescription = {
  name: 'create_document',
  description: '在工作区已有目录中创建 Markdown 或纯文本文件，返回相对路径。同名文件会保留。',
  parameters: {
    type: 'object',
    properties: { path: pathProperty, content: { type: 'string', description: '完整的 UTF-8 文件内容' } },
    required: ['path', 'content'],
    additionalProperties: false,
  },
}

export const editFile: ToolDescription = {
  name: 'edit_file',
  description: '精确替换现有 UTF-8 文本文件中唯一匹配的原文。支持源码、配置和无后缀文本文件，返回相对路径。',
  parameters: {
    type: 'object',
    properties: {
      path: pathProperty,
      old_text: { type: 'string', description: '从原文件读取的文本，须精确且只匹配一次，可包含多行。' },
      new_text: { type: 'string', description: '替换后的文本。空字符串表示删除匹配段落。' },
    },
    required: ['path', 'old_text', 'new_text'],
    additionalProperties: false,
  },
}

async function requireRealDirectory(folder: string) {
  if ((await realpath(folder).catch(() => undefined)) !== folder)
    throw new Error('请选择工作区内已存在的真实目录')
}

async function workspaceFileTarget(directory: string, filename: string) {
  const path = filename.replace(/^\.\//, '')
  if (
    isAbsolute(path) ||
    /[:\\]/.test(path) ||
    Array.from(path).some((char) => char < ' ') ||
    !path.split('/').every((part) => part && visibleWorkspaceEntry(part))
  )
    throw new Error('请提供工作区内可见的相对路径')
  const folder = resolve(await realpath(directory), dirname(path))
  await requireRealDirectory(folder)
  return { path, folder, target: join(folder, basename(path)) }
}

/** Stages changes on the destination filesystem before publishing them. */
async function publishTextFile(
  folder: string,
  text: string,
  signal: AbortSignal | undefined,
  publish: (draft: string) => Promise<void>,
) {
  if (Buffer.byteLength(text) > documentLimit) throw new Error(documentLimitMessage)
  signal?.throwIfAborted()
  const staging = await mkdtemp(join(folder, '.hala-'))
  try {
    const draft = join(staging, 'document')
    await writeFile(draft, text, { encoding: 'utf8', signal })
    await requireRealDirectory(folder)
    signal?.throwIfAborted()
    await publish(draft)
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

/** Creates a document atomically, preserving any existing file at the selected path. */
export async function writeDocument(directory: string, json: string, signal?: AbortSignal) {
  const args: unknown = JSON.parse(json)
  if (
    !args ||
    typeof args !== 'object' ||
    !('path' in args) ||
    typeof args.path !== 'string' ||
    !('content' in args) ||
    typeof args.content !== 'string' ||
    !args.content.trim()
  )
    throw new Error('请提供文件路径和正文')
  const { path, folder, target } = await workspaceFileTarget(directory, args.path)
  if (!/\.(md|txt)$/i.test(path)) throw new Error('只支持新建 .md 或 .txt 文件')
  await publishTextFile(folder, args.content, signal, async (draft) => {
    try {
      await link(draft, target)
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'EEXIST')
        throw new Error('同名文件已存在，请选择新文件名')
      throw new Error('无法在工作区创建文件')
    }
  })
  return path
}

const documentChanges = new Set<string>()
const changed = '文件已发生变化，请重新读取后再修改'

function sameRevision(expected: BigIntStats, actual: BigIntStats | undefined) {
  return (
    actual?.isFile() &&
    expected.dev === actual.dev &&
    expected.ino === actual.ino &&
    expected.size === actual.size &&
    expected.mtimeNs === actual.mtimeNs &&
    expected.ctimeNs === actual.ctimeNs
  )
}

/** Reads the exact bounded revision that the edit will replace. */
async function readRevision(path: string, revision: BigIntStats, signal?: AbortSignal) {
  const handle = await open(
    path,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
  )
  try {
    if (!sameRevision(revision, await handle.stat({ bigint: true }))) throw new Error(changed)
    const bytes = Buffer.alloc(Number(revision.size) + 1)
    let length = 0
    while (length < bytes.length) {
      signal?.throwIfAborted()
      const { bytesRead } = await handle.read(bytes, length, bytes.length - length, null)
      if (!bytesRead) break
      length += bytesRead
    }
    if (length !== Number(revision.size)) throw new Error(changed)
    let text: string
    try {
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0, length))
    } catch {
      throw new Error('请选择有效的 UTF-8 文本文件')
    }
    if (hasNonTextControls(text)) throw new Error('文件包含非文本控制字符')
    return text
  } finally {
    await handle.close()
  }
}

/** Replaces a unique text span and publishes the edit only if the original revision still matches. */
export async function editTextFile(directory: string, json: string, signal?: AbortSignal) {
  const args: unknown = JSON.parse(json)
  if (
    !args ||
    typeof args !== 'object' ||
    !('path' in args) ||
    typeof args.path !== 'string' ||
    !('old_text' in args) ||
    typeof args.old_text !== 'string' ||
    !args.old_text ||
    !('new_text' in args) ||
    typeof args.new_text !== 'string' ||
    hasNonTextControls(args.new_text)
  )
    throw new Error('请提供文件路径、非空原文和有效的替换文本')
  const { old_text: before, new_text: after } = args
  if (before === after) throw new Error('替换文本与原文相同')
  const { path, folder, target } = await workspaceFileTarget(directory, args.path)
  if (documentChanges.has(target)) throw new Error('当前文件正在修改，请稍后重试')
  documentChanges.add(target)
  try {
    signal?.throwIfAborted()
    const revision = await lstat(target, { bigint: true }).catch(() => undefined)
    if (!revision?.isFile()) throw new Error('请选择已有的普通文件')
    if (revision.size > BigInt(documentLimit)) throw new Error(documentLimitMessage)
    await access(target, constants.W_OK)
    const text = await readRevision(target, revision, signal)
    const index = text.indexOf(before)
    if (index < 0) throw new Error('找不到要替换的原文，请重新读取文件')
    if (text.indexOf(before, index + 1) >= 0) throw new Error('原文出现多次，请提供能唯一定位的上下文')
    const revised = text.slice(0, index) + after + text.slice(index + before.length)
    await publishTextFile(folder, revised, signal, async (draft) => {
      await chmod(draft, Number(revision.mode & 0o777n))
      await requireRealDirectory(folder)
      if (!sameRevision(revision, await lstat(target, { bigint: true }).catch(() => undefined)))
        throw new Error(changed)
      signal?.throwIfAborted()
      await rename(draft, target)
    })
    return path
  } finally {
    documentChanges.delete(target)
  }
}
