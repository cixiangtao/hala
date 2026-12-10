import type { ComputerAccess } from '@lohu/protocol'
import { extensionStore, readExtensionSettings } from './extension-store.ts'

/** Persists the Work desktop grant in the host's local data directory. */
export async function openComputerAccess(path: string) {
  const saved = await readExtensionSettings(path)
  const full = saved && typeof saved === 'object' && 'access' in saved && saved.access === 'full'
  const store = extensionStore<ComputerAccess>(path, full ? 'full' : 'ask', (access) => ({ access }))
  return {
    read: store.read,
    write: (access: ComputerAccess) => store.update(() => access),
  }
}
