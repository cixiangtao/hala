import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { pruneTestPackages } from '../apps/desktop/scripts/test-packages.ts'

test('keeps the two newest test images for the active architecture', async ({ onTestFinished }) => {
  const directory = await mkdtemp(join(tmpdir(), 'hala-test-images-'))
  onTestFinished(() => rm(directory, { recursive: true, force: true }))
  const expired = 'Hala-0.2.0-mac-arm64-2026-12-08T13-00-00.000Z.dmg'
  const previous = 'Hala-0.2.0-mac-arm64-2026-12-09T13-00-00.000Z.dmg'
  const latest = 'Hala-0.1.0-mac-arm64-2026-12-10T13-00-00.000Z.dmg'
  const otherPlatform = 'Hala-0.1.0-mac-x64-2026-12-01T13-00-00.000Z.dmg'
  const otherImage = 'Hala-Release.dmg'
  const otherDirectory = 'Hala-0.1.0-mac-arm64-2026-12-01T13-00-00.000Z.dmg'
  await Promise.all(
    [expired, previous, latest, otherPlatform, otherImage].map((name) =>
      writeFile(join(directory, name), ''),
    ),
  )
  await mkdir(join(directory, otherDirectory))

  await pruneTestPackages(directory, 'arm64')

  expect((await readdir(directory)).sort()).toEqual(
    [previous, latest, otherPlatform, otherImage, otherDirectory].sort(),
  )
})
