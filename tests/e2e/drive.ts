/** Drive mode helpers. SwiftShader frames are slow, so tests wait on the reported state, not on time. */
import { expect, type Page } from '@playwright/test'
import type { VehicleKind } from '../../src/contracts'
import { frames, snapshot } from './helpers'
import { patience } from './renderer'

export async function startDrive(page: Page, kind: VehicleKind = 'car') {
  if (kind === 'car') await page.getByTestId('mode-drive').click()
  else {
    await page.getByTestId('vehicle-menu').click()
    await page.getByTestId(`vehicle-${kind}`).click()
  }
  await expectDriving(page, kind)
}

export async function expectDriving(page: Page, kind: VehicleKind) {
  await expect(page.locator('.app')).toHaveAttribute('data-mode', 'drive')
  await expect.poll(async () => (await snapshot(page)).drive?.kind, { timeout: patience(30_000) }).toBe(kind)
}

export async function driven(page: Page) {
  const { drive } = await snapshot(page)
  if (!drive) throw new Error('not driving')
  return drive
}

export const speed = async (page: Page) => (await driven(page)).speedKmh

/** The status is published from animation frames; two of them make sure it is current. */
export async function fresh(page: Page) {
  await frames(page, 3)
  await page.waitForTimeout(150)
  return driven(page)
}

/**
 * Waits until the vehicle stands, then returns where. The speed shown is the forward speed only: after
 * a handbrake turn the car still skids sideways for a moment, so its place must have settled as well.
 */
export async function standstill(page: Page, timeout = patience(45_000)) {
  await expect.poll(async () => Math.abs(await speed(page)), { timeout, intervals: [200] }).toBeLessThan(0.2)
  let last = await fresh(page)
  await expect
    .poll(
      async () => {
        const now = await fresh(page)
        const moved = Math.hypot(now.position[0] - last.position[0], now.position[1] - last.position[1])
        last = now
        return moved
      },
      { message: 'the vehicle never comes to rest', timeout, intervals: [100] },
    )
    .toBeLessThan(0.01)
  return last
}

export interface Pose {
  position: [number, number]
  heading: number
}

/** Metres the second pose is ahead of and to the right of the first. Heading 0 faces -Z. */
export function offset(from: Pose, to: { position: [number, number] }) {
  const dx = to.position[0] - from.position[0]
  const dz = to.position[1] - from.position[1]
  const sin = Math.sin(from.heading)
  const cos = Math.cos(from.heading)
  return { ahead: dx * sin - dz * cos, right: dx * cos + dz * sin }
}

/** Signed change of heading, positive when turning right. */
export const turned = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

/** Points over a vehicle's body, a little inside its outline. */
export function bodyPoints({ position, heading }: Pose, lengthM = 4.1, widthM = 1.75, inset = 0.1): [number, number][] {
  const fx = Math.sin(heading)
  const fz = -Math.cos(heading)
  return [-1, -0.5, 0, 0.5, 1].flatMap((along) =>
    [-1, 0, 1].map((side): [number, number] => {
      const a = along * (lengthM / 2 - inset)
      const s = side * (widthM / 2 - inset)
      return [position[0] + fx * a - fz * s, position[1] + fz * a + fx * s]
    }),
  )
}
