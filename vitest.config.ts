import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'runtime',
          include: ['tests/*.test.ts'],
        },
      },
      './packages/ui/vite.config.ts',
    ],
  },
})
