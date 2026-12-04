import { execFile } from 'node:child_process'
import { cp, mkdir, mkdtemp, rename, rm, symlink } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { api, utils } from '@electron-forge/core'
import manifest from '../package.json' with { type: 'json' }
import { pruneTestPackages } from './test-packages.ts'

if (process.platform !== 'darwin') throw new Error('Hala test packages currently target macOS')

const run = promisify(execFile)
const desktop = fileURLToPath(new URL('../', import.meta.url))
const output = join(desktop, 'dist', 'test-packages', 'darwin-' + process.arch)
await mkdir(output, { recursive: true })
const staging = await mkdtemp(join(output, '.build-'))
const project = join(staging, 'app')

try {
  // The server bundle only needs the native computer-use SDK at runtime.
  await run(
    'corepack',
    [
      'pnpm',
      '--filter',
      '@hala/desktop',
      '--config.node-linker=hoisted',
      'deploy',
      '--legacy',
      '--prod',
      '--prefer-offline',
      project,
    ],
    { cwd: desktop },
  )
  await cp(join(desktop, '../web/dist'), join(project, 'workbench'), { recursive: true })
  const icon = await makeIcon()

  utils.registerForgeConfigForDirectory(project, {
    packagerConfig: {
      appBundleId: 'io.github.cixiangtao.hala',
      executableName: 'Hala',
      icon,
      prune: false,
      osxSign: {
        identity: '-',
        identityValidation: false,
        preAutoEntitlements: false,
        continueOnError: false,
        // Ad-hoc test builds have no signing team ID for Hardened Runtime library validation.
        optionsForFile: () => ({ hardenedRuntime: false }),
      },
    },
  })
  const [build] = await api.package({ dir: project, outDir: join(staging, 'packaged') })
  const disk = join(staging, 'disk')
  await mkdir(disk)
  await rename(join(build.packagedPath, 'Hala.app'), join(disk, 'Hala.app'))
  await symlink('/Applications', join(disk, 'Applications'))
  await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', join(disk, 'Hala.app')])

  const image = join(staging, 'Hala.dmg')
  await run('/usr/bin/hdiutil', ['create', '-volname', 'Hala', '-srcfolder', disk, '-format', 'UDZO', image])
  await run('/usr/bin/hdiutil', ['verify', image])
  const timestamp = new Date().toISOString().replaceAll(':', '-')
  const artifact = join(
    output,
    'Hala-' + manifest.version + '-mac-' + process.arch + '-' + timestamp + '.dmg',
  )
  await rename(image, artifact)
  await pruneTestPackages(output, process.arch)
  console.log(artifact)
} finally {
  utils.unregisterForgeConfigForDirectory(project)
  await rm(staging, { recursive: true, force: true })
}

async function makeIcon() {
  const favicon = join(project, 'workbench/favicon.svg')
  const iconset = join(staging, 'Hala.iconset')
  await mkdir(iconset)
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const suffix = scale === 2 ? '@2x' : ''
      const png = join(iconset, 'icon_' + size + 'x' + size + suffix + '.png')
      const pixels = String(size * scale)
      await run('/usr/bin/sips', ['-s', 'format', 'png', '-z', pixels, pixels, favicon, '--out', png])
    }
  }
  const icon = join(staging, 'Hala.icns')
  await run('/usr/bin/iconutil', ['-c', 'icns', '-o', icon, iconset])
  return icon
}
