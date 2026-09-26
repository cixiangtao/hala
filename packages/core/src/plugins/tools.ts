import type { Context } from 'cordis'
import { link, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, resolve, relative, isAbsolute, join, posix, sep } from 'node:path'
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
const textLimit = 32 * 1024
const rangeSourceLimit = 2 * 1024 * 1024
const rangeLineLimit = 200
const scanLimit = 2000
const scanLimitNotice = '已达到扫描上限。'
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
  {
    name: 'find_files',
    description: '按文件名或路径模式递归查找文件，返回工作区相对路径。',
    parameters: {
      ...parameters,
      properties: {
        path: pathProperty,
        pattern: {
          type: 'string',
          description: '支持 *、? 和 **。例如 *.md 匹配所有层级的文件名，src/**/*.ts 匹配指定路径。',
        },
      },
      required: ['path', 'pattern'],
    },
  },
  {
    name: 'read_file',
    description: '读取 UTF-8 文本。整文件读取上限为 32 KiB，按行读取支持最大 2 MiB 的文件。',
    parameters: {
      ...parameters,
      properties: {
        path: pathProperty,
        start_line: { type: 'integer', minimum: 1, description: '从第几行开始，行号从 1 起算。' },
        line_count: {
          type: 'integer',
          minimum: 1,
          maximum: rangeLineLimit,
          description: '最多读取的行数，按行读取时默认 200。',
        },
      },
    },
  },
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

/** Walks visible files without following links. A null item signals the scan budget was exhausted. */
async function* workspaceFiles(directory: string, signal?: AbortSignal) {
  const dirs = [directory]
  let visited = 0
  while (dirs.length) {
    signal?.throwIfAborted()
    const here = dirs.pop()!
    const entries = await readdir(here, { withFileTypes: true })
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      signal?.throwIfAborted()
      if (!visible(entry.name) || entry.isSymbolicLink()) continue
      if (++visited > scanLimit) {
        yield null
        return
      }
      const path = join(here, entry.name)
      if (entry.isDirectory()) dirs.push(path)
      else if (entry.isFile()) yield path
    }
  }
}

async function search(root: string, directory: string, query: string, signal?: AbortSignal) {
  const hits: string[] = []
  const term = query.toLowerCase()
  for await (const path of workspaceFiles(directory, signal)) {
    if (!path) return [...hits, scanLimitNotice].join('\n')
    if ((await stat(path)).size > textLimit) continue
    const content = await readFile(path, { encoding: 'utf8', signal })
    if (content.includes('\0')) continue
    for (const [index, line] of content.split(/\r?\n/).entries()) {
      if (line.toLowerCase().includes(term))
        hits.push(relative(root, path) + ':' + (index + 1) + ' ' + line.slice(0, 240))
      if (hits.length === 40) return [...hits, '已达到 40 条匹配上限。'].join('\n')
    }
  }
  return hits.join('\n') || '未找到匹配文本。'
}

async function findFiles(root: string, directory: string, pattern: unknown, signal?: AbortSignal) {
  const glob = typeof pattern === 'string' ? pattern.trim().replace(/^\.\//, '') : ''
  if (
    glob.length > 200 ||
    /[\\:[\]{}()!]/.test(glob) ||
    (glob.match(/[*?]/g)?.length ?? 0) > 16 ||
    !glob.split('/').every((part) => part && visible(part))
  )
    throw new Error('请输入工作区内的文件名或路径模式，支持 *、? 和 **。')

  const matches: string[] = []
  const matchPath = glob.includes('/')
  for await (const path of workspaceFiles(directory, signal)) {
    if (!path) return [...matches, scanLimitNotice].join('\n')
    const candidate = matchPath ? relative(directory, path).split(sep).join('/') : basename(path)
    if (!posix.matchesGlob(candidate, glob)) continue
    matches.push(relative(root, path).split(sep).join('/'))
    if (matches.length === 100) return [...matches, '已达到 100 个匹配上限。'].join('\n')
  }
  return matches.join('\n') || '未找到匹配文件。'
}

async function readTextFile(
  path: string,
  size: number,
  args: { start_line?: unknown; line_count?: unknown },
  signal?: AbortSignal,
) {
  const ranged = args.start_line !== undefined || args.line_count !== undefined
  const sizeLimit = ranged ? rangeSourceLimit : textLimit
  const sizeError = ranged
    ? '按行读取支持 2 MiB 以内的文本文件。'
    : '只支持 32 KiB 以内的整文件读取，可指定行号分段查看。'
  if (size > sizeLimit) throw new Error(sizeError)
  const text = await readFile(path, { encoding: 'utf8', signal })
  if (Buffer.byteLength(text) > sizeLimit) throw new Error(sizeError)
  if (text.includes('\0')) throw new Error('请选择文本文件')
  if (!ranged) return text

  const { start_line: start = 1, line_count: count = rangeLineLimit } = args
  if (
    typeof start !== 'number' ||
    !Number.isSafeInteger(start) ||
    start < 1 ||
    typeof count !== 'number' ||
    !Number.isSafeInteger(count) ||
    count < 1 ||
    count > rangeLineLimit
  )
    throw new Error('起始行须从 1 开始，每次可读取 1 至 200 行。')
  if (!text && start === 1) return text
  const lines = text.split(/\r?\n/)
  if (lines.at(-1) === '') lines.pop()
  if (start > lines.length) throw new Error('起始行超出文件范围。')
  const result: string[] = []
  let bytes = 0
  for (const [offset, line] of lines.slice(start - 1, start - 1 + count).entries()) {
    const numbered = `${start + offset}: ${line}`
    bytes += Buffer.byteLength(numbered) + 1
    if (bytes > textLimit) {
      if (!result.length) throw new Error('所选单行超过 32 KiB，无法返回完整内容。')
      break
    }
    result.push(numbered)
  }
  const nextLine = start + result.length
  if (nextLine <= lines.length) result.push(`（还有内容，可从第 ${nextLine} 行继续读取。）`)
  return result.join('\n')
}

/** Binds the built-in read tools to a canonical workspace directory for one run. */
export function createWorkspaceTools(root: string): ToolService {
  return {
    catalog,
    async execute(call, signal) {
      signal?.throwIfAborted()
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
        if (!info.isFile()) throw new Error('指定路径不是文件')
        const range = {
          start_line: 'start_line' in args ? args.start_line : undefined,
          line_count: 'line_count' in args ? args.line_count : undefined,
        }
        return readTextFile(path, info.size, range, signal)
      }
      if (!info.isDirectory()) throw new Error('指定路径不是目录')
      if (call.name === 'find_files')
        return findFiles(root, path, 'pattern' in args ? args.pattern : undefined, signal)
      if (call.name === 'search_text') {
        if (!('query' in args) || typeof args.query !== 'string' || !args.query.trim())
          throw new Error('需要搜索词')
        return search(root, path, args.query.trim(), signal)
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
