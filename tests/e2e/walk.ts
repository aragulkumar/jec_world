import { expect, type Page } from '@playwright/test'
import { distance, frames, snapshot } from './helpers'
import { patience } from './renderer'

export async function enterWalk(page: Page) {
  await page.getByTestId('mode-walk').click()
  await expect(page.locator('.app')).toHaveAttribute('data-mode', 'walk')
  await expect.poll(async () => (await snapshot(page)).walk !== null).toBe(true)
  await waitForRest(page)
}

/** Waits until the reported position and the camera stop changing. Every look follows new pictures, however slow they are. */
export async function waitForRest(page: Page) {
  let last = await walker(page)
  let still = 0
  await expect
    .poll(
      async () => {
        await Promise.all([page.waitForTimeout(400), frames(page, 2)])
        const next = await walker(page)
        const same = distance(next.position, last.position) < 0.02 && distance(next.camera.position, last.camera.position) < 0.05
        still = same ? still + 1 : 0
        last = next
        return still
      },
      { timeout: patience(30_000), intervals: [100] },
    )
    .toBeGreaterThanOrEqual(2)
  return last
}

export async function walker(page: Page) {
  const state = await snapshot(page)
  if (!state.walk) throw new Error('not walking')
  return { ...state.walk, camera: state.camera }
}
