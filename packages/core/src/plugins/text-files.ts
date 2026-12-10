import { LocalizedError } from '@lohu/protocol'

/** Maximum size of a text file that Work can create or edit. */
export const writableTextBytes = 256 * 1024

export class WorkspaceTextError extends LocalizedError {}

/** Rejects content that cannot be stored or round-tripped as plain UTF-8 text. */
export function validateWorkspaceText(text: string) {
  for (const character of text) {
    if (character < '\t' || (character > '\r' && character < ' ') || character === '\u007f')
      throw new WorkspaceTextError({ code: 'TEXT_CONTROL_CHARACTERS' })
    if (character.length === 1 && character >= '\ud800' && character <= '\udfff')
      throw new WorkspaceTextError({ code: 'TEXT_INVALID_UTF8' })
  }
}

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

/** Decodes valid UTF-8 without stripping a BOM or altering line endings. */
export function decodeWorkspaceText(bytes: Uint8Array) {
  let text: string
  try {
    text = utf8.decode(bytes)
  } catch {
    throw new WorkspaceTextError({ code: 'TEXT_INVALID_UTF8' })
  }
  validateWorkspaceText(text)
  return text
}
