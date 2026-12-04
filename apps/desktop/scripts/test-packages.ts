import { readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'

const keep = 2
const packageName = /^Hala-[\w.+-]+-mac-(\w+)-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z)\.dmg$/

/** Retains the two most recently built test images for the given architecture. */
export async function pruneTestPackages(directory: string, architecture: string) {
  const entries = await readdir(directory, { withFileTypes: true })
  const packages = entries.flatMap((entry) => {
    const match = entry.isFile() && packageName.exec(entry.name)
    return match && match[1] === architecture ? [{ name: entry.name, builtAt: match[2] }] : []
  })
  const expired = packages.sort((a, b) => b.builtAt.localeCompare(a.builtAt)).slice(keep)
  await Promise.all(expired.map(({ name }) => rm(join(directory, name), { force: true })))
}
