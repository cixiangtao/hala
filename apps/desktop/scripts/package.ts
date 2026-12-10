import { execFile } from 'node:child_process'
import { cp, mkdir, mkdtemp, rename, rm, symlink } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { api, utils } from '@electron-forge/core'
import manifest from '../package.json' with { type: 'json' }
import { pruneTestPackages } from './test-packages.ts'

if (process.platform !== 'darwin') throw new Error('Lohu test packages currently target macOS')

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
      '@lohu/desktop',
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
      // Preserve the macOS application identity across the rename.
      appBundleId: 'io.github.cixiangtao.hala',
      executableName: 'Lohu',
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
  await rename(join(build.packagedPath, 'Lohu.app'), join(disk, 'Lohu.app'))
  await symlink('/Applications', join(disk, 'Applications'))
  await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', join(disk, 'Lohu.app')])

  const image = join(staging, 'Lohu.dmg')
  await run('/usr/bin/hdiutil', ['create', '-volname', 'Lohu', '-srcfolder', disk, '-format', 'UDZO', image])
  await run('/usr/bin/hdiutil', ['verify', image])
  const timestamp = new Date().toISOString().replaceAll(':', '-')
  const artifact = join(
    output,
    'Lohu-' + manifest.version + '-mac-' + process.arch + '-' + timestamp + '.dmg',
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
  const iconset = join(staging, 'Lohu.iconset')
  await mkdir(iconset)
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const suffix = scale === 2 ? '@2x' : ''
      const png = join(iconset, 'icon_' + size + 'x' + size + suffix + '.png')
      const pixels = String(size * scale)
      await run('/usr/bin/sips', ['-s', 'format', 'png', '-z', pixels, pixels, favicon, '--out', png])
    }
  }
  const icon = join(staging, 'Lohu.icns')
  await run('/usr/bin/iconutil', ['-c', 'icns', '-o', icon, iconset])
  return icon
}
