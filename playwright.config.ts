import { defineConfig } from '@playwright/test'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  timeout: 20000,
  use: {
    baseURL: 'http://127.0.0.1:4497',
    channel: process.env.PLAYWRIGHT_CHANNEL,
    viewport: { width: 1360, height: 850 },
  },
  webServer: {
    command: 'node apps/server/src/main.ts',
    url: 'http://127.0.0.1:4497/api/config',
    env: {
      PORT: '4497',
      AGENT_PROFILE: 'scripted',
      HALA_DATA_DIR: join(tmpdir(), 'hala-e2e-' + process.pid),
      HALA_WORKSPACE: 'examples/notes',
    },
    reuseExistingServer: false,
  },
})
