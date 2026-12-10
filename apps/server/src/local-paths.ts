import { stat } from 'node:fs/promises'

/** Prefer the new path once it exists and reuse existing data in place after a rename. */
export async function reuseLocalPath(current: string, legacy: string) {
  try {
    await stat(current)
    return current
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
  }
  try {
    await stat(legacy)
    return legacy
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
    return current
  }
}
