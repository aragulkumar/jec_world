import raw from '../../data/appearance.json'
import type { AppearanceFile } from '../contracts'

export const appearance = raw as unknown as AppearanceFile

/** Top of the highest drawn part, for buildings whose look was read from the video. */
export const drawnTopM = (id: string): number | undefined => appearance.buildings[id]?.topM
