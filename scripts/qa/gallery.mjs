/**
 * One page with all pairs of pictures from `qa:compare`, by part of the world, each with what it cost.
 *
 *   node scripts/qa/gallery.mjs                                    writes reports/visual-qa/realism/README.md
 *   node scripts/qa/gallery.mjs --part 1-buildings --base <url>    prints one part, with links that work in a pull request
 *
 * Options: --only 01,04 (these pairs first, the others folded away).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { options } from './browser.mjs'

const ROOT = resolve(import.meta.dirname, '../../reports/visual-qa/realism')
/** Folder, what it shows, the pull request it belongs to if any, and whether both halves must look the same: then the pairs are folded away. */
const PARTS = [
  ['11-programme', 'The whole programme: before it began, and now', 13],
  ['1-buildings', 'Buildings, landmarks, street furniture', 2],
  ['2-light', 'Light and shadows', 4],
  ['3-plants', 'Plants', 5],
  ['4-people', 'People', 6],
  ['5-vehicles', 'Vehicles', 7],
  ['6-ground', 'Ground and roads', 8],
  ['7-atmosphere', 'Sky, wind and water', 9],
  ['8-performance', 'Performance: nothing may look different', 10, true],
  ['9-entrance', 'Main gate', 11],
  ['9-check', 'Visual check', 11],
  ['10-final', 'Final pass', 12],
  ['11-optimisation', 'Optimisation: two samples in place of four on sharp displays', 13],
  ['12-software', 'Without a graphics card: the detail the app chooses by itself'],
  ['12-camera', 'The camera behind walker and bus'],
]

const { part, base = 'compare', only } = options()
const read = (folder) => JSON.parse(readFileSync(join(ROOT, 'compare', folder, 'index.json'), 'utf8')).pairs
const count = (value) => value.toLocaleString('en-US')
const change = ([before, after]) => (before === after ? count(after) : `${count(before)} → ${count(after)}`)

const show = (folder, { file, title, conditions, changedPixelsPercent, frameMs, calls, triangles }) => {
  const facts = [conditions, `${changedPixelsPercent} % of pixels changed`]
  if (frameMs) facts.push(`${change(frameMs)} ms a picture`)
  if (calls) facts.push(`draw calls ${change(calls)}`)
  if (triangles) facts.push(`triangles ${change(triangles)}`)
  return `**${title}** (${facts.join('; ')})\n![${title}](${base}/${folder}/${file})\n`
}

const folded = (title, lines) => `<details><summary>${title}</summary>\n\n${lines.join('\n')}\n</details>\n`

if (part) {
  const pairs = read(part)
  const first = only ? String(only).split(',') : pairs.map(({ file }) => file.slice(0, 2))
  const chosen = first.flatMap((number) => pairs.filter(({ file }) => file.startsWith(number)))
  const rest = pairs.filter((pair) => !chosen.includes(pair))
  console.log([...chosen.map((pair) => show(part, pair)), ...(rest.length ? [folded(`${rest.length} more pairs`, rest.map((pair) => show(part, pair)))] : [])].join('\n'))
} else {
  const there = PARTS.filter(([folder]) => existsSync(join(ROOT, 'compare', folder, 'index.json'))).map(([folder, title, pull, same]) => ({ folder, title, pull, same, pairs: read(folder) }))
  const total = there.reduce((sum, { pairs }) => sum + pairs.length, 0)
  const anchor = (title) => title.toLowerCase().replace(/[^a-z0-9 -]/g, '').replaceAll(' ', '-')
  const page = [
    '# Before and after',
    '',
    `${total} pairs. Each half is a screenshot of the running app: same camera, time of day, window and quality. Left the build before a change, right the build with it. Made with \`pnpm qa:compare\`, without a card with \`pnpm qa:processor\`, this page with \`pnpm qa:gallery\`; numbers are in [\`reports/performance\`](../../performance).`,
    '',
    '| Part | Pull request | Pairs |',
    '| --- | --- | ---: |',
    ...there.map(({ title, pull, pairs }) => `| [${title}](#${anchor(title)}) | ${pull ? `#${pull}` : 'none, straight into `main`'} | ${pairs.length} |`),
    '',
    ...there.flatMap(({ folder, title, same, pairs }) => {
      const lines = pairs.map((pair) => show(folder, pair))
      return [`## ${title}`, '', ...(same ? [folded(`${pairs.length} pairs`, lines)] : lines)]
    }),
  ]
  writeFileSync(join(ROOT, 'README.md'), page.join('\n'))
  console.log(`${total} pairs in ${there.length} parts`)
}
