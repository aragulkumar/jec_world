import type { Lighting } from '../contracts'

export interface SkyPreset {
  /** Haze at the horizon. The surroundings fade into this colour. */
  horizon: string
  zenith: string
  cloud: string
  /** Light round the sun. */
  glow: string
  /** Higher means fewer clouds. */
  cover: number
  stars: number
  /** Far towers in the haze. */
  skyline: string
  hemiSky: string
  hemiGround: string
  hemi: number
  sun: string
  sunIntensity: number
  /** Light from the other side, as a share of the sun. */
  fill: number
  sunPosition: [number, number, number]
}

export const SKY: Record<Lighting, SkyPreset> = {
  // Clear, neutral daylight as in the campus video: white walls stay white.
  day: {
    horizon: '#dbe8ef',
    zenith: '#7fb2de',
    cloud: '#ffffff',
    glow: '#3a3428',
    cover: 0.52,
    stars: 0,
    skyline: '#b4c7d4',
    hemiSky: '#dfeaf6',
    hemiGround: '#bdb7a8',
    hemi: 1.5,
    sun: '#fff2df',
    sunIntensity: 2.65,
    fill: 0.3,
    sunPosition: [430, 440, 420],
  },
  dusk: {
    horizon: '#f0b78c',
    zenith: '#7d86b4',
    cloud: '#ffd9bd',
    glow: '#7a3a12',
    cover: 0.5,
    stars: 0,
    skyline: '#c58f7c',
    hemiSky: '#cdbcd4',
    hemiGround: '#7a6c60',
    hemi: 1.45,
    sun: '#ffa566',
    sunIntensity: 2.5,
    fill: 0.42,
    sunPosition: [-620, 220, 180],
  },
  night: {
    horizon: '#16233f',
    zenith: '#070d1f',
    cloud: '#1d2b48',
    glow: '#0a1020',
    cover: 0.56,
    stars: 0.85,
    skyline: '#101a30',
    hemiSky: '#6f86bd',
    hemiGround: '#1c2230',
    hemi: 1.75,
    sun: '#93aee6',
    sunIntensity: 0.6,
    fill: 0.42,
    sunPosition: [260, 520, -200],
  },
}
