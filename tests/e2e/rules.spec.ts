/** The owner's rules for vehicles inside the campus (AGENTS.md, 2026-12-26). */
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { collectProblems, DESKTOP, openCampus, PHONE, reportDir, snapshot, withContext } from './helpers'
import { expectDriving } from './drive'
import { patience } from './renderer'

const REPORT_DIR = reportDir('rules')
const OFFERED = ['vehicle-car', 'vehicle-bicycle', 'vehicle-motorbike', 'vehicle-rickshaw', 'vehicle-bus']

const { structures } = JSON.parse(readFileSync(new URL('../../data/landmarks.json', import.meta.url), 'utf8'))
const gate = structures.find((item: { id: string }) => item.id === 'main-gate') as { x: number; z: number; heading: number }
/** Metres in front of the main gate; negative on the campus side. */
const beforeGate = ([x, z]: number[]) => (x - gate.x) * Math.sin(gate.heading) - (z - gate.z) * Math.cos(gate.heading)

const life = async (page: Page) => (await snapshot(page)).life!
const count = (vehicles: { kind: string }[], kind: string) => vehicles.filter((vehicle) => vehicle.kind === kind).length

async function expectMenu(page: Page, opener: string) {
  await page.getByTestId(opener).click()
  const entries = page.locator('.picker__list button')
  await expect(entries).toHaveCount(OFFERED.length)
  expect(await entries.evaluateAll((list) => list.map((item) => item.getAttribute('data-testid')))).toEqual(OFFERED)
}

for (const [name, options] of [
  ['desktop', { viewport: DESKTOP }],
  ['phone', PHONE],
] as const) {
  test(`${name}: only cars and college buses inside, student bikes outside, and five vehicles to drive`, async ({ browser }) => {
    test.setTimeout(patience(150_000))
    await withContext(browser, options, async (page) => {
      const problems = collectProblems(page)
      await openCampus(page)

      const { vehicles, traffic } = await life(page)
      const all = [...vehicles, ...traffic]
      expect([...new Set(all.map((vehicle) => vehicle.kind))].sort(), 'no bicycle or auto-rickshaw before the visitor drives').toEqual(['bus', 'car', 'motorbike'])
      const bikes = vehicles.filter((vehicle) => vehicle.kind === 'motorbike')
      expect(bikes).toHaveLength(8)
      for (const { id, position } of bikes) {
        expect(beforeGate(position), `${id} is outside the gate`).toBeGreaterThan(3)
        expect(Math.hypot(position[0] - gate.x, position[1] - gate.z), `${id} is by the gate`).toBeLessThan(36)
      }
      expect(count(traffic, 'motorbike'), 'no motorbike drives by itself').toBe(0)
      expect(count(all, 'car'), 'cars inside before the visitor drives').toBeLessThanOrEqual(3)
      expect({ cars: count(vehicles, 'car'), buses: count(vehicles, 'bus') }, 'parked').toEqual({ cars: 2, buses: 8 })
      expect({ cars: count(traffic, 'car'), buses: count(traffic, 'bus') }, 'driving by themselves').toEqual({ cars: 1, buses: 3 })

      await expectMenu(page, 'vehicle-menu')
      await page.screenshot({ path: `${REPORT_DIR}/menu-${name}.jpg`, quality: 80 })

      // A motorbike is inside only because the visitor brought it, and the menu stays the same.
      await page.getByTestId('vehicle-motorbike').click()
      await expectDriving(page, 'motorbike')
      expect((await snapshot(page)).drive!.vehicleId).toBe('own-motorbike')
      const after = await life(page)
      const added = after.vehicles.filter((vehicle) => !vehicles.some((parked) => parked.id === vehicle.id))
      expect(added.map((vehicle) => vehicle.id)).toEqual(['own-motorbike'])
      expect(count(after.traffic, 'motorbike')).toBe(0)
      await expectMenu(page, 'vehicle-switch')
      expect(problems).toEqual([])
    })
  })
}
