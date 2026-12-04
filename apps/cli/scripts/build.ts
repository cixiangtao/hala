import { chmod, cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { build } from 'esbuild'

await rm('dist', { recursive: true, force: true })
const result = await build({
  entryPoints: ['src/cli.ts'],
  outdir: 'dist',
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'node',
  target: 'node24',
  metafile: true,
  external: ['@trycua/cua-driver'],
  banner: {
    js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  },
})
await cp('../web/dist', 'dist/workbench', { recursive: true })
await chmod('dist/cli.js', 0o755)

const ui = '../../packages/ui'
await mkdir('dist/licenses')
const files = {
  'ui.md': ui + '/dist/THIRD_PARTY_UI.md',
  'shadcn.txt': ui + '/LICENSE.shadcn',
  'dm-sans.txt': ui + '/node_modules/@fontsource-variable/dm-sans/LICENSE',
  'space-mono.txt': ui + '/node_modules/@fontsource/space-mono/LICENSE',
}
await Promise.all(Object.entries(files).map(([name, source]) => cp(source, join('dist/licenses', name))))

const packageRoots = new Set<string>()
for (const input of Object.keys(result.metafile.inputs)) {
  const packageRoot = /^(.+\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(input)?.[1]
  if (packageRoot) packageRoots.add(packageRoot)
}
const notices = await Promise.all(
  [...packageRoots].sort().map(async (root) => {
    const { name, version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as {
      name: string
      version: string
    }
    const files = (await readdir(root)).filter((file) => /^(licen[cs]e|copying|notice)(\.|$)/i.test(file))
    const texts = await Promise.all(files.sort().map((file) => readFile(join(root, file), 'utf8')))
    return '# ' + name + '@' + version + '\n\n' + texts.join('\n\n')
  }),
)
await writeFile('dist/licenses/server.md', notices.join('\n\n'))
