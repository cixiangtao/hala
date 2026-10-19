import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { LocalizedError } from '@hala/protocol'

/** Reads operator-owned settings from a file that may not exist yet. */
export async function readExtensionSettings(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined
    throw new LocalizedError({ code: 'EXTENSION_SETTINGS_UNAVAILABLE' })
  }
}

/** Serializes updates and publishes the in-memory state only after atomic replacement. */
export function extensionStore<T>(
  path: string,
  initial: T,
  serialize: (state: T) => unknown = (state) => state,
) {
  let current = initial
  let pending = Promise.resolve()
  return {
    read: () => current,
    update(change: (current: T) => T | Promise<T>) {
      const write = pending.then(async () => {
        const next = await change(current)
        const temp = path + '.' + crypto.randomUUID()
        try {
          await mkdir(dirname(path), { recursive: true, mode: 0o700 })
          await writeFile(temp, JSON.stringify(serialize(next), null, 2) + '\n', { flag: 'wx', mode: 0o600 })
          await rename(temp, path)
          current = next
        } catch {
          await rm(temp, { force: true }).catch(() => undefined)
          throw new LocalizedError({ code: 'EXTENSION_SETTINGS_UNAVAILABLE' })
        }
      })
      pending = write.catch(() => undefined)
      return write
    },
  }
}
