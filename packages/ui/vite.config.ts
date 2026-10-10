import { defineConfig } from 'vite'
import tailwind from '@tailwindcss/vite'
export default defineConfig({
  plugins: [tailwind()],
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: 'index', cssFileName: 'styles' },
    rolldownOptions: {
      external: (id) =>
        /^(react|react-dom)(\/|$)/.test(id) ||
        id.startsWith('@base-ui/react/') ||
        id === 'class-variance-authority' ||
        id === 'cn' ||
        id === '@hala/protocol' ||
        id === 'lucide-react' ||
        id === 'react-markdown',
    },
  },
})
