/**
 * Runs a command with browsers for Windows, on Linux through Wine: Chrome's own Direct3D path with Microsoft's shader
 * compiler, as Edge and Chrome use them on every Windows computer. That compiler refuses things all others accept.
 *
 *   node scripts/qa/windows.mjs [--lanes 2] <command …>
 *   node scripts/qa/windows.mjs pnpm exec playwright test
 *
 * Whoever connects to WINDOWS_BROWSER gets a browser of its own; WINDOWS_LANES tells how many fit into the memory.
 * Nothing is installed: everything is downloaded once into ~/.cache/jec-world-windows (2 GB) and can be deleted at any
 * time. Needs a graphics card with a Vulkan driver, a display (nothing is shown on it) and unzip.
 */
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { freemem, homedir, userInfo } from 'node:os'
import { dirname, join } from 'node:path'

const HOME = process.env.WINDOWS_QA_HOME ?? join(homedir(), '.cache/jec-world-windows')
/** The browser is the one Playwright's version stands for. `inside` is the folder an archive wraps its files in. */
const PIECES = {
  wine: {
    url: 'https://github.com/Kron4ek/Wine-Builds/releases/download/11.23/wine-11.23-amd64-wow64.tar.xz',
    sha256: '9f5cda8a0f5f8ca0e08337fd133952ae49f0eddf9f63a6879ccec47cdfcc294d',
    inside: 'wine-11.23-amd64-wow64',
  },
  // Direct3D 11 on top of Vulkan.
  dxvk: { url: 'https://github.com/doitsujin/dxvk/releases/download/v3.2.1/dxvk-3.2.1.tar.gz', sha256: '18798917339c189a6b310f7f72a52fb85bbffc3b2c947b7934b5d271e522405c', inside: 'dxvk-3.2.1' },
  browser: {
    url: 'https://storage.googleapis.com/chrome-for-testing-public/159.0.8154.112/win64/chrome-headless-shell-win64.zip',
    sha256: '7ad3b156ffc0c19e6cb6ecb2767c00b4d97496425d1792688e1a98bed58e8ccd',
    inside: 'chrome-headless-shell-win64',
  },
  node: {
    url: 'https://nodejs.org/dist/v24.24.0/node-v24.24.0-win-x64.zip',
    sha256: '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc',
    inside: 'node-v24.24.0-win-x64',
  },
  // Microsoft's shader compiler, as Mozilla keeps it for its own builds. Wine has one of its own that is not as strict.
  fxc: { url: 'https://raw.githubusercontent.com/mozilla/fxc2/master/dll/d3dcompiler_47.dll', sha256: '4432bbd1a390874f3f0a503d45cc48d346abc3a8c0213c289f4b615bf0ee84f3' },
}
const DIRECT3D = ['d3d11', 'dxgi', 'd3d10core']
const FLAGS = [
  '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-gpu-sandbox',
  // What the browser draws its own pages with does not start here. The scene does not use it.
  '--disable-skia-graphite', '--disable-features=SkiaGraphite',
]
const PORT = '9350'
/** Playwright's server ends with its input, and what Wine gives it for one cannot be read. This one never says a word. */
const START = `Object.defineProperty(process, 'stdin', { value: new (require('stream').PassThrough)() }); require(process.argv[1])`
/** What a browser with the scene in it takes, and what the computer keeps for everything else. */
const LANE_GB = 2.5
const SPARE_GB = 2

const at = (...parts) => join(HOME, ...parts)
/** A path as Wine's programs see it. */
const seen = (path) => `Z:${path.replaceAll('/', '\\')}`

async function fetchPiece(name) {
  if (existsSync(at(name))) return
  const { url, sha256, inside } = PIECES[name]
  console.log(`Downloading ${url}`)
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  const found = createHash('sha256').update(data).digest('hex')
  if (found !== sha256) throw new Error(`${url} is not the file it was: ${found}`)
  const work = at(`${name}.part`)
  rmSync(work, { recursive: true, force: true })
  mkdirSync(work, { recursive: true })
  const file = join(work, url.split('/').at(-1))
  writeFileSync(file, data)
  if (inside) {
    const { status } = url.endsWith('.zip') ? spawnSync('unzip', ['-q', file, '-d', work], { stdio: 'inherit' }) : spawnSync('tar', ['-xf', file, '-C', work], { stdio: 'inherit' })
    if (status !== 0) throw new Error(`Could not unpack ${file}`)
  }
  renameSync(inside ? join(work, inside) : work, at(name))
  rmSync(work, { recursive: true, force: true })
}

const env = {
  ...process.env,
  PATH: `${at('wine/bin')}:${process.env.PATH}`,
  WINEPREFIX: at('prefix'),
  WINEDEBUG: '-all',
  WINEDLLOVERRIDES: `mscoree,mshtml,winemenubuilder.exe=;${DIRECT3D},d3dcompiler_47=n`,
  DXVK_LOG_LEVEL: 'none',
  DXVK_CONFIG: 'dxgi.hideNvidiaGpu = False',
  DXVK_STATE_CACHE_PATH: HOME,
}
delete env.WAYLAND_DISPLAY

function wine(...args) {
  const { status } = spawnSync('wine', args, { env, stdio: 'ignore' })
  if (status !== 0) throw new Error(`wine ${args.join(' ')} failed`)
}

/** Windows itself: a folder that Wine fills once. */
function makePrefix() {
  if (existsSync(at('prefix/ready'))) return
  console.log('Setting up Windows')
  rmSync(at('prefix'), { recursive: true, force: true })
  wine('wineboot', '-i')
  // Without a window of its own for crashes, and with the display that knows Vulkan.
  wine('reg', 'add', 'HKCU\\Software\\Wine\\WineDbg', '/v', 'ShowCrashDialog', '/t', 'REG_DWORD', '/d', '0', '/f')
  wine('reg', 'add', 'HKCU\\Software\\Wine\\Drivers', '/v', 'Graphics', '/d', 'x11', '/f')
  const system = at('prefix/drive_c/windows/system32')
  for (const name of DIRECT3D) copyFileSync(at('dxvk/x64', `${name}.dll`), join(system, `${name}.dll`))
  copyFileSync(at('fxc/d3dcompiler_47.dll'), join(system, 'd3dcompiler_47.dll'))
  writeFileSync(at('prefix/ready'), '')
}

const args = process.argv.slice(2)
const asked = args[0] === '--lanes' ? Number(args.splice(0, 2)[1]) : 3
if (!args.length) {
  console.error('usage: node scripts/qa/windows.mjs [--lanes 2] <command …>')
  process.exit(2)
}
mkdirSync(HOME, { recursive: true })
for (const name of Object.keys(PIECES)) await fetchPiece(name)
makePrefix()

const lanes = Math.max(1, Math.min(asked, Math.floor((freemem() / 2 ** 30 - SPARE_GB) / LANE_GB)))
const inPackage = (from, name) => realpathSync(createRequire(from).resolve(`${name}/package.json`))
const playwright = dirname(['@playwright/test', 'playwright', 'playwright-core'].reduce(inPackage, import.meta.url))
const log = at('browser.log')
const file = openSync(log, 'w')
const server = spawn('wine', [at('node/node.exe'), '-e', START, seen(join(playwright, 'cli.js')), 'run-server', '--host', '127.0.0.1', '--port', PORT, '--path', '/windows', '--unsafe'], {
  env,
  stdio: ['ignore', file, file],
  detached: true,
})
closeSync(file)

let code = 1
try {
  while (!readFileSync(log, 'utf8').includes('Listening on')) {
    if (server.exitCode !== null) throw new Error(`Windows did not start, see ${log}`)
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  const launch = { headless: true, executablePath: seen(at('browser/chrome-headless-shell.exe')), args: FLAGS }
  console.log(`Chrome for Windows, ${lanes} at a time`)
  const run = spawn(args[0], args.slice(1), {
    stdio: 'inherit',
    env: {
      ...process.env,
      WINDOWS_BROWSER: `ws://127.0.0.1:${PORT}/windows?${new URLSearchParams({ browser: 'chromium', 'launch-options': JSON.stringify(launch) })}`,
      WINDOWS_LANES: String(lanes),
      E2E_GPU: 'd3d11',
    },
  })
  // Playwright stops its web server only when it is interrupted, not when it is told to end.
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => run.kill('SIGINT'))
  code = await new Promise((resolve) => run.on('close', (status) => resolve(status ?? 1)))
} finally {
  spawnSync('wineserver', ['-k'], { env })
  spawnSync('wineserver', ['-w'], { env })
  // Browsers that were still open leave their profiles behind, 40 MB each.
  const temp = at('prefix/drive_c/users', userInfo().username, 'AppData/Local/Temp')
  for (const name of existsSync(temp) ? readdirSync(temp) : []) if (name.startsWith('playwright')) rmSync(join(temp, name), { recursive: true, force: true })
}
process.exit(code)
