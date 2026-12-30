/** What draws in the browser tests: this machine's graphics card, or the processor where there is none. E2E_GPU chooses. */
import { accessSync, constants, readdirSync } from 'node:fs'

const RENDERERS: Record<string, string[]> = {
  swiftshader: ['--use-angle=swiftshader'],
  vulkan: ['--use-angle=vulkan', '--enable-features=Vulkan'],
  gl: ['--use-angle=gl-egl'],
  metal: ['--use-angle=metal'],
  d3d11: ['--use-angle=d3d11'],
}

function found(): string {
  if (process.platform === 'darwin') return 'metal'
  if (process.platform === 'win32') return 'd3d11'
  try {
    const cards = readdirSync('/dev/dri').filter((name) => name.startsWith('renderD'))
    for (const name of cards) accessSync(`/dev/dri/${name}`, constants.R_OK | constants.W_OK)
    return cards.length ? 'gl' : 'swiftshader'
  } catch {
    return 'swiftshader'
  }
}

const renderer = process.env.E2E_GPU ?? found()
if (!RENDERERS[renderer]) throw new Error(`Unknown E2E_GPU ${renderer}: use ${Object.keys(RENDERERS).join(', ')}`)

export const RENDERER_FLAGS = [...RENDERERS[renderer], '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
/** Pictures take some hundred milliseconds each, and the app draws with low detail and fewer pixels. */
export const BY_PROCESSOR = renderer === 'swiftshader'
/** Browsers for Windows, whose shaders go through Direct3D and Microsoft's compiler. */
export const WINDOWS = renderer === 'd3d11'
/** A time limit as a graphics card needs it, in milliseconds. In software a picture may take two seconds on a slow clock. */
export const patience = (ms: number) => Math.min(ms * (BY_PROCESSOR ? 4 : WINDOWS ? 2 : 1), 900_000)
