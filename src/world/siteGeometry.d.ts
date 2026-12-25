/** The parts of scripts/site-geometry.mjs that the scene shares with the generators. */
declare module '*/scripts/site-geometry.mjs' {
  export interface Forecourt {
    id: string
    mid: [number, number]
    normal: [number, number]
    width: number
    depth: number
  }
  export function porchAreas(campus: unknown, appearance: unknown): Forecourt[]
  export function inForecourt(point: [number, number], area: Forecourt): boolean
}
