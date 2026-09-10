import type { Context } from 'cordis'
import { readFile, readdir, realpath, stat } from 'node:fs/promises'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import type { ToolService } from '../contracts.ts'

const schema = {
  type: 'object',
  properties: { path: { type: 'string' } },
  required: ['path'],
  additionalProperties: false,
}

export const workspaceTools = {
  name: 'workspace-tools',
  provide: ['tools'],
  async apply(ctx: Context, directory: string) {
    const root = await realpath(directory)
    const service: ToolService = {
      catalog: [
        { name: 'list_files', description: '列出相对目录中的文件，根目录为 .', parameters: schema },
        { name: 'read_file', description: '读取工作区内的 UTF-8 文本文件', parameters: schema },
      ],
      async execute(call) {
        if (!service.catalog.some((tool) => tool.name === call.name)) throw new Error('未知工具')
        let args
        try {
          args = JSON.parse(call.args)
        } catch {
          throw new Error('工具参数必须是 JSON')
        }
        if (
          !args ||
          typeof args.path !== 'string' ||
          !args.path ||
          Object.keys(args).length !== 1 ||
          isAbsolute(args.path)
        ) {
          throw new Error('请提供一个相对路径')
        }
        const path = await realpath(resolve(root, args.path)).catch(() => {
          throw new Error('找不到指定路径')
        })
        const local = relative(root, path)
        if (local === '..' || local.startsWith('..' + sep) || isAbsolute(local)) throw new Error('路径超出工作区')
        const info = await stat(path)
        if (call.name === 'list_files') {
          if (!info.isDirectory()) throw new Error('指定路径不是目录')
          const files = await readdir(path, { withFileTypes: true })
          return (
            files
              .map((file) => file.name + (file.isDirectory() ? '/' : ''))
              .sort()
              .join('\n') || '（空目录）'
          )
        }
        if (!info.isFile() || info.size > 32768) throw new Error('只支持 32 KiB 以内的文本文件')
        return readFile(path, 'utf8')
      },
    }
    ctx.provide('tools', service)
  },
}
