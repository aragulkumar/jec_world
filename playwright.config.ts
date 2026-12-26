import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'
import { BY_PROCESSOR, RENDERER_FLAGS } from './tests/e2e/renderer'

const localChromium = process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)

// Each worktree can pick its own port so it never tests another worktree's preview server.
const port = Number(process.env.E2E_PORT ?? 4173)
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './tests/e2e',
  // Without a graphics card a picture with all detail takes seconds.
  timeout: BY_PROCESSOR ? 300_000 : 90_000,
  expect: { timeout: BY_PROCESSOR ? 30_000 : 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL,
    browserName: 'chromium',
    headless: true,
    viewport: { width: 1440, height: 900 },
    launchOptions: {
      ...(localChromium ? { executablePath: localChromium } : {}),
      args: ['--no-sandbox', ...RENDERER_FLAGS, '--disable-dev-shm-usage'],
    },
    trace: 'retain-on-failure',
  },
  webServer: {
    // Vite refuses a second preview of one project unless told otherwise; --strictPort still guards the port.
    command: `node_modules/.bin/vite preview --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
