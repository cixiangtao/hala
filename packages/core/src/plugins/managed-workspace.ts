import { mkdirSync, realpathSync, rmdirSync } from 'node:fs'
import { mkdir, realpath } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { WorkspaceError } from '../contracts.ts'

const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/

/** Initializes the host's workspace root without following a link at the managed location. */
export async function openManagedWorkspaceRoot(path: string) {
  try {
    const root = join(await realpath(dirname(path)), basename(path))
    await mkdir(root, { recursive: true, mode: 0o700 })
    if ((await realpath(root)) === root) return root
  } catch {
    // The host can report a stable error without depending on filesystem error text.
  }
  throw new WorkspaceError({ code: 'MANAGED_WORKSPACE_UNAVAILABLE' })
}

/** Allocates a directory while the synchronous session-store transaction owns the binding. */
export function createManagedWorkspace(root: string, sessionId: string) {
  const date = new Date()
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-')
  const parent = join(root, day)
  let directory = join(parent, uuid.test(sessionId) ? sessionId : crypto.randomUUID())
  try {
    if (realpathSync(root) !== root) throw new WorkspaceError({ code: 'MANAGED_WORKSPACE_UNAVAILABLE' })
    mkdirSync(parent, { recursive: true, mode: 0o700 })
    if (realpathSync(parent) !== parent) throw new WorkspaceError({ code: 'MANAGED_WORKSPACE_UNAVAILABLE' })
    try {
      mkdirSync(directory, { mode: 0o700 })
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error) || error.code !== 'EEXIST') throw error
      // A directory left by an interrupted transaction may already exist.
      directory = join(parent, crypto.randomUUID())
      mkdirSync(directory, { mode: 0o700 })
    }
    return directory
  } catch {
    throw new WorkspaceError({ code: 'MANAGED_WORKSPACE_UNAVAILABLE' })
  }
}

/** Rolls back our allocation without removing files if the directory is already in use. */
export function discardManagedWorkspace(path: string | undefined) {
  if (!path) return
  try {
    rmdirSync(path)
  } catch {
    // Keep directories that could not be safely removed.
  }
}
