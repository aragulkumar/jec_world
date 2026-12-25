import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

const localChromium = process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)

// Each worktree can pick its own port so it never tests another worktree's preview server.
const port = Number(process.env.E2E_PORT ?? 4173)
const baseURL = `http://127.0.0.1:${port}`

/**
 * The browser draws in software by default, which works on every machine. E2E_GPU=vulkan or E2E_GPU=gl
 * uses the graphics card instead: the same tests, several times faster.
 */
const GPU: Record<string, string[]> = {
  swiftshader: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  vulkan: ['--use-angle=vulkan', '--enable-features=Vulkan'],
  gl: ['--use-angle=gl-egl'],
}
const gpu = GPU[process.env.E2E_GPU ?? 'swiftshader'] ?? GPU.swiftshader

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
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
      args: ['--no-sandbox', ...gpu, '--ignore-gpu-blocklist', '--disable-dev-shm-usage'],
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
