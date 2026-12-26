/**
 * What the running app holds in memory, as the system counts it and not as the app estimates it: the page's own
 * process, the browser's graphics process (where the driver keeps its programs) and the memory on the graphics card.
 *
 *   node scripts/qa/memory.mjs <built folder>… [--runs 3] [--only desktop,sharp,phone] [--gpu gl|vulkan] [--out file.json]
 *
 * All builds are open at the same time, each in a browser of its own. Linux only: it reads /proc, and nvidia-smi for a card with that driver.
 */
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { DESKTOP, launch, openCampus, options, PHONE, serve } from './browser.mjs'

const PROFILES = { desktop: DESKTOP, sharp: { ...DESKTOP, deviceScaleFactor: 2 }, phone: PHONE }
/** Browser and driver keep what they no longer use for some seconds. */
const REST_MS = 9000

const { runs = 3, only = 'desktop,sharp,phone', gpu = 'gl', out } = options()
const folders = process.argv.slice(2, process.argv.findIndex((value) => value.startsWith('--')) + 1 || undefined).filter((value) => !value.startsWith('--'))
if (!folders.length) throw new Error('Name at least one built folder')

const read = (path) => {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}
/** `key: 123 kB` anywhere in one of the kernel's tables, in megabytes. */
const field = (text, key) => {
  const [, value, unit] = text.match(new RegExp(`^${key}:\\s+(\\d+)\\s*(\\w*)`, 'm')) ?? [0, 0, 'B']
  return Number(value) / { B: 1048576, '': 1048576, kB: 1024, KiB: 1024, MB: 1, MiB: 1 }[unit]
}

/** Memory of a process that no other has, and its part of what is shared. */
function ownMemory(pid) {
  const sums = read(`/proc/${pid}/smaps_rollup`)
  return field(sums, 'Anonymous') + field(sums, 'Pss_Shmem') + field(sums, 'Swap')
}

/** Memory on the graphics card: the kernel tells it for every open device, once per client. */
function cardMemory(pid) {
  const clients = new Map()
  for (const name of readdirSync(`/proc/${pid}/fdinfo`)) {
    const info = read(`/proc/${pid}/fdinfo/${name}`)
    const id = info.match(/^drm-client-id:\s+(\d+)/m)?.[1]
    if (!id) continue
    // Without what the driver only keeps to use it again: the kernel may take that back at any time.
    const regions = [...info.matchAll(/^drm-resident-(\w+):/gm)].map(([, region]) => field(info, `drm-resident-${region}`) - field(info, `drm-purgeable-${region}`))
    clients.set(`${info.match(/^drm-pdev:\s+(\S+)/m)?.[1]} ${id}`, regions.reduce((sum, value) => sum + value, 0))
  }
  let sum = [...clients.values()].reduce((all, value) => all + value, 0)
  if (gpu === 'vulkan') {
    try {
      const table = execFileSync('nvidia-smi', ['pmon', '-c', '1', '-s', 'm'], { encoding: 'utf8' })
      for (const line of table.split('\n')) {
        const [, process_, , memory] = line.trim().split(/\s+/)
        if (Number(process_) === pid) sum += Number(memory) || 0
      }
    } catch {
      // another make of card: the kernel's numbers are all there is
    }
  }
  return sum
}

async function measure(folder, profile) {
  const server = await serve(folder)
  const browser = await launch(gpu)
  try {
    const context = await browser.newContext(PROFILES[profile])
    const page = await context.newPage()
    await openCampus(page, server.url)
    await page.waitForTimeout(REST_MS)
    const session = await context.newCDPSession(page)
    for (let turn = 0; turn < 3; turn += 1) await session.send('HeapProfiler.collectGarbage')
    await page.waitForTimeout(300)
    const heap = await session.send('Runtime.getHeapUsage')
    const { processInfo } = await (await browser.newBrowserCDPSession()).send('SystemInfo.getProcessInfo')
    const largest = (type) => Math.max(...processInfo.filter((entry) => entry.type === type).map(({ id }) => ownMemory(id)))
    const card = Math.max(...processInfo.filter(({ type }) => type === 'GPU').map(({ id }) => cardMemory(id)))
    const result = { heap: heap.usedSize / 1048576, arrays: (heap.backingStorageSize ?? 0) / 1048576, page: largest('renderer'), graphics: largest('GPU'), card }
    return { ...result, all: result.page + result.graphics + result.card }
  } finally {
    await browser.close()
    server.close()
  }
}

const middle = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]
const results = {}
for (const profile of only.split(',')) {
  const taken = folders.map(() => [])
  for (let run = 0; run < Number(runs); run += 1) {
    const found = await Promise.all(folders.map((folder) => measure(folder, profile)))
    found.forEach((result, index) => taken[index].push(result))
  }
  results[profile] = Object.fromEntries(
    folders.map((folder, index) => [
      basename(folder),
      Object.fromEntries(Object.keys(taken[index][0]).map((key) => [key, Number(middle(taken[index].map((run) => run[key])).toFixed(1))])),
    ]),
  )
  console.log(`\n${profile} (${gpu}), MB, middle of ${runs}\n${''.padEnd(16)}${['heap', 'arrays', 'page', 'graphics', 'card', 'all'].map((name) => name.padStart(10)).join('')}`)
  for (const [name, row] of Object.entries(results[profile])) console.log(name.padEnd(16) + Object.values(row).map((value) => value.toFixed(1).padStart(10)).join(''))
}
if (out) writeFileSync(out, `${JSON.stringify({ gpu, runs: Number(runs), unit: 'MB', results }, null, 1)}\n`)
