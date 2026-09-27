/** Maximum size of a text file that Work can create or edit. */
export const writableTextBytes = 256 * 1024

export class WorkspaceTextError extends Error {}

/** Rejects content that cannot be stored or round-tripped as plain UTF-8 text. */
export function validateWorkspaceText(text: string) {
  for (const character of text) {
    if (character < '\t' || (character > '\r' && character < ' ') || character === '\u007f')
      throw new WorkspaceTextError('文件包含非文本控制字符')
    if (character.length === 1 && character >= '\ud800' && character <= '\udfff')
      throw new WorkspaceTextError('请选择有效的 UTF-8 文本文件')
  }
}

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

/** Decodes valid UTF-8 without stripping a BOM or altering line endings. */
export function decodeWorkspaceText(bytes: Uint8Array) {
  let text: string
  try {
    text = utf8.decode(bytes)
  } catch {
    throw new WorkspaceTextError('请选择有效的 UTF-8 文本文件')
  }
  validateWorkspaceText(text)
  return text
}
