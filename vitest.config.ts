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
      {
        test: {
          name: 'e2e',
          include: ['tests/e2e/**/*.spec.ts'],
          globalSetup: './tests/e2e/server.ts',
          testTimeout: 20_000,
        },
      },
    ],
  },
})
