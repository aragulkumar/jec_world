/** Road graph from OpenStreetMap; parking spots and gatherings are estimates. */
import raw from '../../data/generated/life.json'
import type { LifeData } from '../contracts'

export const life = raw as unknown as LifeData
