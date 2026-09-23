import type { Context } from 'cordis'
import { link, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, resolve, relative, isAbsolute, join, sep } from 'node:path'
import type { ToolService, ToolDescription } from '../contracts.ts'

const pathProperty = { type: 'string', description: '工作区内的相对路径，根目录为 .' }
const parameters = {
  type: 'object',
  properties: { path: pathProperty },
  required: ['path'],
  additionalProperties: false,
}
const skipped = new Set(['node_modules', 'dist', 'build', 'coverage'])
const visible = (name: string) => !name.startsWith('.') && !skipped.has(name)
export const createDocument: ToolDescription = {
  name: 'create_document',
  description: '在工作区已有目录中创建 Markdown 或纯文本文件，返回相对路径。同名文件会保留。',
  parameters: {
    ...parameters,
    properties: {
      path: { type: 'string', description: '工作区内的相对文件路径，例如 docs/guide.md' },
      content: { type: 'string', description: '完整的 UTF-8 文件内容' },
    },
    required: ['path', 'content'],
  },
}
const catalog: ToolDescription[] = [
  { name: 'list_files', description: '列出目录中的文件和子目录', parameters },
  { name: 'read_file', description: '读取 32 KiB 以内的 UTF-8 文本文件', parameters },
  {
    name: 'search_text',
    description: '在目录中按字面量搜索文本，返回相对路径、行号和匹配行',
    parameters: {
      ...parameters,
      properties: { path: pathProperty, query: { type: 'string' } },
      required: ['path', 'query'],
    },
  },
]

/** Creates a visible workspace document and publishes it atomically without replacing an existing file. */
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

  const path = args.path.replace(/^\.\//, '')
  if (
    isAbsolute(path) ||
    /[:\\]/.test(path) ||
    Array.from(path).some((char) => char < ' ') ||
    !path.split('/').every((part) => part && visible(part))
  )
    throw new Error('请提供工作区内可见的相对路径')
  if (!/\.(md|txt)$/i.test(path) || Buffer.byteLength(args.content) > 256 * 1024)
    throw new Error('只支持不超过 256 KiB 的 .md 或 .txt 文件')

  const root = await realpath(directory)
  const folder = resolve(root, dirname(path))
  const actual = await realpath(folder).catch(() => undefined)
  if (actual !== folder) throw new Error('请选择工作区内已存在的真实目录')
  signal?.throwIfAborted()
  const target = join(folder, basename(path))
  const staging = await mkdtemp(join(folder, '.hala-'))
  try {
    const draft = join(staging, 'document')
    await writeFile(draft, args.content, { encoding: 'utf8', signal })
    signal?.throwIfAborted()
    await link(draft, target).catch((error: unknown) => {
      if (error instanceof Error && 'code' in error && error.code === 'EEXIST')
        throw new Error('同名文件已存在，请选择新文件名')
      throw new Error('无法在工作区创建文件')
    })
    return path
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

async function search(root: string, directory: string, query: string) {
  const dirs = [directory],
    hits: string[] = []
  let visited = 0
  while (dirs.length) {
    const here = dirs.pop()!
    const entries = await readdir(here, { withFileTypes: true })
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (!visible(entry.name) || entry.isSymbolicLink()) continue
      if (++visited > 2000) return [...hits, '已达到扫描上限。'].join('\n')
      const path = join(here, entry.name)
      if (entry.isDirectory()) {
        dirs.push(path)
        continue
      }
      if (!entry.isFile() || (await stat(path)).size > 32768) continue
      const content = await readFile(path, 'utf8')
      if (content.includes('\0')) continue
      for (const [index, line] of content.split(/\r?\n/).entries()) {
        if (line.toLowerCase().includes(query.toLowerCase()))
          hits.push(relative(root, path) + ':' + (index + 1) + ' ' + line.slice(0, 240))
        if (hits.length === 40) return [...hits, '已达到 40 条匹配上限。'].join('\n')
      }
    }
  }
  return hits.join('\n') || '未找到匹配文本。'
}

/** Binds the built-in read tools to a canonical workspace directory for one run. */
export function createWorkspaceTools(root: string): ToolService {
  return {
    catalog,
    async execute(call) {
      if (!catalog.some((tool) => tool.name === call.name)) throw new Error('未知工具')
      const args: unknown = JSON.parse(call.args)
      if (
        !args ||
        typeof args !== 'object' ||
        !('path' in args) ||
        typeof args.path !== 'string' ||
        !args.path ||
        isAbsolute(args.path)
      )
        throw new Error('请提供相对路径')
      const path = await realpath(resolve(root, args.path)).catch(() => {
        throw new Error('找不到指定路径')
      })
      const local = relative(root, path)
      if (isAbsolute(local) || (local && local.split(sep).some((part) => !visible(part))))
        throw new Error('路径不在允许访问的工作区范围内')
      const info = await stat(path)
      if (call.name === 'read_file') {
        if (!info.isFile() || info.size > 32768) throw new Error('只支持 32 KiB 以内的文本文件')
        const text = await readFile(path, 'utf8')
        if (text.includes('\0')) throw new Error('请选择文本文件')
        return text
      }
      if (!info.isDirectory()) throw new Error('指定路径不是目录')
      if (call.name === 'search_text') {
        if (!('query' in args) || typeof args.query !== 'string' || !args.query.trim())
          throw new Error('需要搜索词')
        return search(root, path, args.query.trim())
      }
      const files = await readdir(path, { withFileTypes: true })
      return (
        files
          .filter((f) => visible(f.name))
          .map((f) => f.name + (f.isDirectory() ? '/' : ''))
          .sort()
          .join('\n') || '（空目录）'
      )
    },
  }
}

export const workspaceTools = {
  name: 'workspace-tools',
  provide: ['tools'],
  apply(ctx: Context, directory: string) {
    ctx.provide('tools', createWorkspaceTools(directory))
  },
}
