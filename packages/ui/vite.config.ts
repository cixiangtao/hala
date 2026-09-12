import { defineConfig } from 'vite'
import tailwind from '@tailwindcss/vite'
export default defineConfig({
  plugins: [tailwind()],
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: 'index', cssFileName: 'styles' },
    rollupOptions: {
      external: (id) =>
        /^(react|react-dom)(\/|$)/.test(id) ||
        id === 'cn' ||
        id.startsWith('@radix-ui/') ||
        id === 'lucide-react' ||
        id === 'react-markdown',
    },
  },
})
