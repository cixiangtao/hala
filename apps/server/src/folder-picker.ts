import {
  defaultLocale,
  LocalizedError,
  messageText,
  type Locale,
  type MessageReference,
} from '@lohu/protocol'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const runFile = promisify(execFile)
const chooseFolder = `
on run argv
  activate
  try
    return POSIX path of (choose folder with prompt (item 1 of argv))
  on error number -128
    return ""
  end try
end run
`

export class FolderPickerError extends LocalizedError {
  readonly status: 501 | 503

  constructor(message: MessageReference | string, status: 501 | 503) {
    super(message)
    this.status = status
  }
}

/** Opens a native picker on the host and returns a filesystem path, or null on cancellation. */
export async function pickWorkspaceDirectory(
  signal: AbortSignal,
  locale: Locale = defaultLocale,
  purpose: 'workspace' | 'plugin' = 'workspace',
): Promise<string | null> {
  if (process.platform !== 'darwin') throw new FolderPickerError({ code: 'WORKSPACE_PICK_UNSUPPORTED' }, 501)

  try {
    const { stdout } = await runFile(
      '/usr/bin/osascript',
      [
        '-e',
        chooseFolder,
        messageText(
          { code: purpose === 'plugin' ? 'AGENT_PLUGIN_PICK_PROMPT' : 'WORKSPACE_PICK_PROMPT' },
          locale,
        ),
      ],
      { signal },
    )
    // Remove osascript's line ending while preserving whitespace in directory names.
    return stdout.replace(/\n$/, '') || null
  } catch (error) {
    if (signal.aborted) throw error
    throw new FolderPickerError({ code: 'WORKSPACE_PICK_FAILED' }, 503)
  }
}
