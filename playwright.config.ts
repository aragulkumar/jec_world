import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'
import { patience, RENDERER_FLAGS } from './tests/e2e/renderer'

const localChromium = process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)

// Each worktree can pick its own port so it never tests another worktree's preview server.
const port = Number(process.env.E2E_PORT ?? 4173)
const baseURL = `http://127.0.0.1:${port}`

/** Where scripts/qa/windows.mjs starts Chrome for Windows. */
const windows = process.env.WINDOWS_BROWSER

export default defineConfig({
  testDir: './tests/e2e',
  timeout: patience(90_000),
  expect: { timeout: patience(10_000) },
  fullyParallel: false,
  workers: Number(process.env.WINDOWS_LANES ?? 1),
  // Wine now and then freezes a browser for good. The second try gets a new one, and the report calls the test flaky.
  retries: windows ? 1 : 0,
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL,
    browserName: 'chromium',
    headless: true,
    viewport: { width: 1440, height: 900 },
    ...(windows
      ? { connectOptions: { wsEndpoint: windows } }
      : {
          launchOptions: {
            ...(localChromium ? { executablePath: localChromium } : {}),
            args: ['--no-sandbox', ...RENDERER_FLAGS, '--disable-dev-shm-usage'],
          },
        }),
    // A recording has to come out of Wine piece by piece, which takes minutes, and that of a test that passes is thrown away.
    trace: windows ? 'on-first-retry' : 'retain-on-failure',
  },
  webServer: {
    // Vite refuses a second preview of one project unless told otherwise; --strictPort still guards the port.
    command: `node_modules/.bin/vite preview --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
