import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const runFile = promisify(execFile)
const chooseFolder = `
activate
try
  return POSIX path of (choose folder with prompt "选择 Hala 的工作区文件夹")
on error number -128
  return ""
end try
`

export class FolderPickerError extends Error {
  readonly status: 501 | 503

  constructor(message: string, status: 501 | 503) {
    super(message)
    this.status = status
  }
}

/** Opens a native picker on the host and returns a filesystem path, or null on cancellation. */
export async function pickWorkspaceDirectory(signal: AbortSignal): Promise<string | null> {
  if (process.platform !== 'darwin') throw new FolderPickerError('系统文件夹选择目前仅支持 macOS。', 501)

  try {
    const { stdout } = await runFile('/usr/bin/osascript', ['-e', chooseFolder], { signal })
    // Remove osascript's line ending while preserving whitespace in directory names.
    return stdout.replace(/\n$/, '') || null
  } catch (error) {
    if (signal.aborted) throw error
    throw new FolderPickerError('无法打开系统文件夹选择器，请在 macOS 桌面会话中重试。', 503)
  }
}
