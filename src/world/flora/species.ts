/**
 * The kinds of plants on the campus. What the owner's video shows (docs/VIDEO-SURVEY.md): open, olive
 * coloured trees in the planters of the plaza, dark dense shade trees and light green bushes south of
 * the avenue, young royal palms on its median. The other kinds are common in Chennai and are estimates;
 * no plant is surveyed. Sizes are metres of a grown plant, before each one is scaled.
 */
import type { PictureName } from './leafPictures'

interface Look {
  /** leaf colours to pick from, as the share of light they send back */
  greens: string[]
  bark: string
  leaf: PictureName
  /** blossom, on a share of the plants that carry it */
  bloom?: PictureName
}

export interface TreeKind extends Look {
  form: 'tree' | 'bush'
  /** middle of the crown above the ground, and its radii */
  crown: { y: number; rx: number; ry: number }
  trunk: { r: number; fork: number; lean: number; limbs: number }
  /** clumps of leaves that make up the crown, their radius, how many sprays each has and how wide a spray is */
  clumps: { count: number; r: number; sprays: number; size: number; /** lowest place of a clump, -1 is the foot of the crown */ low: number }
  variants: number
}

export interface PalmKind extends Look {
  form: 'palm'
  trunk: { r: number; tall: number; foot: number; bend: number; shaft: number }
  fronds: { count: number; length: number; width: number; droop: number; rise: number }
  nuts: boolean
  variants: number
}

export interface TuftKind extends Look {
  form: 'tuft'
  crown: { y: number; rx: number; ry: number }
  /** upright pictures of grass that cross each other, their width and height, and how far from the middle they stand */
  cards: number
  size: number
  spread: number
  variants: number
}

export type PlantKind = TreeKind | PalmKind | TuftKind

export const SPECIES = {
  /** planters of the plaza: a short trunk that forks low, clumps of small olive leaves, sky between them */
  olive: {
    form: 'tree',
    greens: ['#66712f', '#5d6c31', '#727636', '#566a2e', '#6d7030'],
    bark: '#8a7d6e',
    leaf: 'small',
    crown: { y: 4.3, rx: 2.55, ry: 1.95 },
    trunk: { r: 0.12, fork: 1.75, lean: 0.35, limbs: 4 },
    clumps: { count: 12, r: 0.92, sprays: 15, size: 1.12, low: -0.45 },
    variants: 2,
  },
  /** a grown shade tree: dense, dark, broader than it is tall */
  shade: {
    form: 'tree',
    greens: ['#51652f', '#4a5d2b', '#5b6e35', '#55632a', '#626f35'],
    bark: '#786a5a',
    leaf: 'broad',
    bloom: 'flame',
    crown: { y: 5.1, rx: 3.9, ry: 3.1 },
    trunk: { r: 0.24, fork: 2.1, lean: 0.4, limbs: 5 },
    clumps: { count: 19, r: 1.32, sprays: 15, size: 1.55, low: -0.55 },
    variants: 2,
  },
  /** a flat, wide umbrella of feathery leaves */
  umbrella: {
    form: 'tree',
    greens: ['#667a3c', '#5c7036', '#728341', '#617538'],
    bark: '#897a68',
    leaf: 'feather',
    bloom: 'flame',
    crown: { y: 5.9, rx: 4.6, ry: 1.75 },
    trunk: { r: 0.22, fork: 2.6, lean: 0.5, limbs: 5 },
    clumps: { count: 17, r: 1.2, sprays: 13, size: 1.5, low: -0.3 },
    variants: 1,
  },
  /** taller than wide */
  upright: {
    form: 'tree',
    greens: ['#4c602e', '#546733', '#5d6f37'],
    bark: '#7d6f60',
    leaf: 'broad',
    crown: { y: 5.3, rx: 2.15, ry: 3.35 },
    trunk: { r: 0.17, fork: 2.3, lean: 0.2, limbs: 4 },
    clumps: { count: 15, r: 1.02, sprays: 13, size: 1.25, low: -0.75 },
    variants: 1,
  },
  /** median of the avenue, young as in the video: a short, swollen, pale trunk, green shaft, arching fronds */
  royal: {
    form: 'palm',
    greens: ['#64793f', '#6f8447', '#5a6e39'],
    bark: '#aaa293',
    leaf: 'frond',
    trunk: { r: 0.145, tall: 1.85, foot: 0.19, bend: 0.07, shaft: 0.7 },
    fronds: { count: 13, length: 2.35, width: 0.95, droop: 1.35, rise: 1.2 },
    nuts: false,
    variants: 1,
  },
  /** thin, curved and ringed, with long hanging fronds */
  coconut: {
    form: 'palm',
    greens: ['#687d40', '#748748', '#5e733a'],
    bark: '#84786a',
    leaf: 'frond',
    trunk: { r: 0.14, tall: 7.6, foot: 0.23, bend: 1.15, shaft: 0 },
    fronds: { count: 21, length: 3.7, width: 1.25, droop: 2.5, rise: 0.85 },
    nuts: true,
    variants: 2,
  },
  /** a thick round bush */
  shrub: {
    form: 'bush',
    greens: ['#71853e', '#637636', '#7e8d42', '#5a6c33'],
    bark: '#5d4f3f',
    leaf: 'dense',
    crown: { y: 0.56, rx: 0.95, ry: 0.64 },
    trunk: { r: 0.028, fork: 0.1, lean: 0, limbs: 0 },
    clumps: { count: 9, r: 0.46, sprays: 8, size: 0.62, low: -0.62 },
    variants: 2,
  },
  /** long shoots with papery flowers */
  bougainvillea: {
    form: 'bush',
    greens: ['#5f7437', '#697e3d'],
    bark: '#6d5b47',
    leaf: 'dense',
    bloom: 'bracts',
    crown: { y: 0.66, rx: 1, ry: 0.76 },
    trunk: { r: 0.032, fork: 0.12, lean: 0, limbs: 0 },
    clumps: { count: 10, r: 0.48, sprays: 8, size: 0.66, low: -0.62 },
    variants: 1,
  },
  /** wild grass */
  tuft: {
    form: 'tuft',
    greens: ['#7b8743', '#8d8b4c', '#a0975c', '#6d7d3c', '#958f52'],
    bark: '#6d5b47',
    leaf: 'grass',
    crown: { y: 0.24, rx: 0.3, ry: 0.26 },
    cards: 4,
    size: 0.52,
    spread: 0.06,
    variants: 1,
  },
  /** a stand of reeds at the edge of the wetland */
  reed: {
    form: 'tuft',
    greens: ['#5f6d38', '#6d7443', '#546331', '#777a49'],
    bark: '#6d5b47',
    leaf: 'grass',
    crown: { y: 1.05, rx: 1.45, ry: 1.1 },
    cards: 9,
    size: 1.75,
    spread: 0.85,
    variants: 1,
  },
} satisfies Record<string, PlantKind>

export type SpeciesName = keyof typeof SPECIES

/** Colours of blossom: six of bougainvillea, two of trees. A plant names one of them, or the number after the last. */
export const BLOOMS = ['#e0307a', '#c92a9b', '#ef5da0', '#f2f0ea', '#f08a24', '#d6224a', '#e8632a', '#f2b21f']

/** Every shape that is grown: a species and which of its variants. Its place in the list is its number everywhere. */
export const SHAPES: { name: SpeciesName; variant: number }[] = (Object.keys(SPECIES) as SpeciesName[]).flatMap((name) =>
  Array.from({ length: SPECIES[name].variants }, (_, variant) => ({ name, variant })),
)

/** Number of a species' variant in SHAPES; `pick` from 0 to 1 chooses among them. */
export function shapeOf(name: SpeciesName, pick: number): number {
  const first = SHAPES.findIndex((shape) => shape.name === name)
  return first + Math.min(SPECIES[name].variants - 1, Math.floor(pick * SPECIES[name].variants))
}

/** Middle and radii of the crown of a grown plant, palms included. */
export function crownOf(kind: PlantKind): { y: number; rx: number; ry: number } {
  if (kind.form !== 'palm') return kind.crown
  const { trunk, fronds } = kind
  return { y: trunk.tall + trunk.shaft, rx: fronds.length * 0.82, ry: 1.3 }
}
