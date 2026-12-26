/** Turns data/landmarks.json into a few merged geometries. */
import type { CampusData } from '../../data/campus'
import { landmarks } from '../../data/landmarks'
import { buildAvenue } from './avenue'
import { buildChannel } from './channel'
import { buildCourtyard } from './courtyard'
import { buildBoard, buildLines, buildPost, buildShelter } from './entrance'
import { buildFlag } from './flags'
import { buildGate } from './gate'
import { Mesher } from './mesher'
import { buildObelisk } from './obelisk'
import { buildPavilion } from './pavilion'
import { buildPlaza } from './plaza'
import { buildLetterSign, buildPlatform, floorUnder } from './signs'
import { buildSports } from './sports'

export function buildLandmarks(campus: CampusData, detail: boolean) {
  // On phones the shadow of a kerb is smaller than a pixel of the shadow map.
  const solid = new Mesher(detail ? {} : { shadowsFrom: 0.4 })
  const glow = new Mesher()
  const ground = new Mesher({ laid: true })
  const water = new Mesher({ motion: true, bare: true })
  const cloth = new Mesher({ motion: true, bare: true })
  const net = new Mesher({ uv: true, bare: true })
  buildPlaza(campus, solid, ground, glow)
  buildSports(solid, ground, net, detail)
  buildCourtyard(solid, ground, net, glow)
  buildAvenue(solid, ground, detail)
  buildLines(solid, detail)
  for (const item of landmarks.structures) {
    if (item.kind === 'gate') buildGate(item, solid, glow, detail)
    else if (item.kind === 'pavilion') buildPavilion(item, solid, detail)
    else if (item.kind === 'channel') buildChannel(item, solid, water, detail)
    else if (item.kind === 'obelisk') buildObelisk(item, solid, detail)
    else if (item.kind === 'platform') buildPlatform(item, solid)
    else if (item.kind === 'letters') buildLetterSign(item, solid, glow, floorUnder(landmarks.structures, item.x, item.z), detail)
    else if (item.kind === 'board') buildBoard(item, solid)
    else if (item.kind === 'post') buildPost(item, solid, detail)
    else if (item.kind === 'shelter') buildShelter(item, solid, detail)
    else if (item.kind === 'flagpole') buildFlag(item, solid, cloth, floorUnder(landmarks.structures, item.x, item.z), detail)
  }
  return {
    solid: solid.geometry(),
    glow: glow.geometry(),
    ground: ground.geometry(),
    water: water.geometry(),
    cloth: cloth.geometry(),
    net: net.geometry(),
  }
}
