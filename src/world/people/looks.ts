/** How people are dressed. All of them are invented; the same index always dresses the same way. */
import { CUTS, type HairStyle } from './body'

export interface PersonLook {
  /** which of CUTS */
  cut: number
  hairStyle: HairStyle
  top: string
  trousers: string
  skin: string
  hair: string
  bag: string
  shoes: string
  /** second colour of a pattern, the scarf, the band of the card and the soles */
  trim: string
  /** cloth of the top */
  pattern: 'plain' | 'stripes' | 'checks' | 'print' | 'badge'
  carries: 'none' | 'book'
  bagKind: 'none' | 'rucksack' | 'satchel'
  scarf: boolean
  card: boolean
  /** overall size, 1 is 1.73 m */
  size: number
}

/** The student the visitor walks as. */
export const STUDENT_LOOK: PersonLook = {
  cut: 3,
  hairStyle: 'swept',
  top: '#2f78b4',
  trousers: '#27313f',
  skin: '#b08469',
  hair: '#15100e',
  bag: '#d9791f',
  shoes: '#e6e4de',
  trim: '#1d2733',
  pattern: 'plain',
  carries: 'none',
  bagKind: 'rucksack',
  scarf: false,
  card: true,
  size: 1,
}

const SHIRTS = ['#eef0ee', '#dfe6ee', '#a9c3dc', '#f0e9dc', '#5b7fa6', '#8d9aa5', '#d8c7b4', '#33475e', '#b9cdb9', '#7a3b41', '#2c2f36']
const TEES = ['#22252b', '#e7e5df', '#2d4a6b', '#6d2f36', '#3e5a48', '#8b8f92', '#c79a3c', '#4b3c5c', '#b8543c']
const KURTAS = ['#8e2f4a', '#bd8742', '#1f6d74', '#d7cbb8', '#5a3b77', '#b74a3a', '#2f5d8c', '#e2ddd2', '#6d7550', '#c77f92', '#263b52']
const TROUSERS = ['#23262c', '#2a3340', '#3a3d42', '#4d463d', '#1c1e23', '#6f685c']
const JEANS = ['#2c3d57', '#43597a', '#1f2b3d', '#23262c', '#5d7391']
const LEGGINGS = ['#e9e5da', '#22252b', '#3a2b3f', '#c9b79a', '#2d3c52', '#6e2c3b']
const SKINS = ['#b48a6e', '#98705a', '#7b5746', '#c6a187', '#a67e66', '#89634f']
const HAIRS = ['#15100e', '#0f0d0d', '#1d1512', '#241a15']
const BAGS = ['#25303f', '#1c1d21', '#7a3038', '#36564a', '#56606b', '#c0702a', '#3d3a5c', '#8a7a5c']
const SHOES = ['#1d1b1a', '#2c2320', '#dcdad4', '#4a3324', '#5a5f66', '#e8e6e0']
const SANDALS = ['#4a3324', '#6b4a30', '#1d1b1a', '#8a6a48']
const BANDS = ['#1f3f8a', '#1f3f8a', '#a02a2a', '#22252b']
const TRIMS = ['#e6d9b8', '#2a3a52', '#a8323e', '#f0eee6', '#c99a3c', '#5a2f4f']

export function personLook(index: number): PersonLook {
  const roll = (salt: number) => {
    const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
    return value - Math.floor(value)
  }
  const pick = <T,>(list: readonly T[], salt: number) => list[Math.floor(roll(salt) * list.length)]
  // Those who stand together have numbers in a row; theirs are kept far apart.
  const vary = <T,>(list: readonly T[], salt: number, step: number) => list[Math.floor(((index * step + roll(salt) * 0.12) % 1) * list.length)]
  const woman = roll(6) < 0.44
  const cut = woman ? (roll(1) < 0.55 ? 4 : roll(1) < 0.8 ? 5 : 6) : roll(1) < 0.36 ? 0 : roll(1) < 0.6 ? 1 : roll(1) < 0.78 ? 2 : 3
  const { top, legs } = CUTS[cut]
  const kurta = top === 'kurta'
  const tee = top === 'tee'
  const bag = roll(9)
  const bagKind = bag < (woman ? 0.28 : 0.5) ? 'rucksack' : bag < (woman ? 0.52 : 0.56) ? 'satchel' : 'none'
  const scarf = kurta && bagKind !== 'rucksack' && roll(10) < 0.7
  const card = !scarf && roll(11) < 0.6
  const plain = roll(12)
  return {
    cut,
    hairStyle: woman ? pick(['tail', 'plait', 'loose', 'plait', 'bun', 'tail'] as const, 7) : roll(7) < 0.6 ? 'crop' : 'swept',
    top: vary(kurta ? KURTAS : tee ? TEES : SHIRTS, 2, 0.618034),
    trousers: vary(kurta ? LEGGINGS : legs === 'slim' ? JEANS : TROUSERS, 3, 0.754878),
    skin: vary(SKINS, 4, 0.569840),
    hair: pick(HAIRS, 5),
    bag: pick(BAGS, 13),
    shoes: pick(woman && kurta ? SANDALS : SHOES, 14),
    trim: card ? pick(BANDS, 15) : pick(TRIMS, 15),
    pattern: tee ? (plain < 0.85 ? 'plain' : 'stripes') : kurta ? (plain < 0.5 ? 'plain' : 'print') : plain < 0.55 ? 'plain' : plain < 0.78 ? 'checks' : 'stripes',
    carries: roll(16) < 0.13 ? 'book' : 'none',
    bagKind,
    scarf,
    card,
    size: woman ? 0.89 + roll(8) * 0.08 : 0.95 + roll(8) * 0.09,
  }
}

/** The two at the main gate, dressed as in the owner's pictures: a blue polo shirt with a small white emblem, dark trousers, a cap, a card. */
export function guardLook(index: number): PersonLook {
  return {
    ...personLook(index + 3),
    cut: CUTS.length - 1,
    hairStyle: 'cap',
    top: '#203f97',
    trousers: '#1b1c21',
    skin: SKINS[1 + (index % 2)],
    bag: index % 2 ? '#c9d2e4' : '#202126',
    shoes: '#141416',
    trim: '#23252c',
    pattern: 'badge',
    carries: 'none',
    bagKind: 'none',
    scarf: false,
    card: true,
    size: 0.98 + (index % 2) * 0.03,
  }
}

/** Who drives a college bus: a khaki shirt and no bag. */
export function driverLook(id: string): PersonLook {
  const index = [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0)
  return {
    ...personLook(index),
    cut: 0,
    hairStyle: 'crop',
    top: '#a28f63',
    trousers: '#6d5f42',
    pattern: 'plain',
    carries: 'none',
    bagKind: 'none',
    scarf: false,
    card: false,
    size: 0.97,
  }
}
