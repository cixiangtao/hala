import { build } from 'esbuild'

await build({
  entryPoints: ['src/main.ts', 'src/server.ts'],
  outdir: 'dist',
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node24',
  external: ['electron', '@trycua/cua-driver'],
  // Some bundled npm dependencies use CommonJS to load Node built-ins.
  banner: {
    js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  },
})
