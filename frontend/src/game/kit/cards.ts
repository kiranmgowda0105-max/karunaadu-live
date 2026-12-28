// What the game knows about each model from Blender without loading its shape.
import data from './cards.json' with { type: 'json' }
import type { Trade } from '../buildings/names.ts'

/** Places are in metres from the middle of the plot. The front looks to +z. */
type Spot = { x: number; z: number; turn: number }
export type Card = {
  /** A landmark has its own file. Things on the street are only drawn close by. */
  set?: 'landmark' | 'street'
  /** How many steps the shape uses for one metre. */
  grain: number
  w: number; d: number; h: number; floors: number
  /** Triangles of the full model and of the far-away one. */
  triangles: number[]
  /** Four versions, each with a colour for walls, trim and accents. */
  looks: string[][]
  signs: (Spot & { y: number; w: number; h: number; kind: string })[]
  shops: (Spot & { w: number; trade: Trade | 'any' | 'closed' })[]
  plants: { x: number; y: number; z: number; w: number; h: number; color: string }[]
  /** Where someone may stand on a balcony or a roof, and where a flag may fly. */
  spots?: (Spot & { y: number; kind: 'balcony' | 'roof' | 'flag' })[]
  solids: { x0: number; x1: number; z0: number; z1: number; height: number; /** Where it starts, for what hangs above the ground. */ from?: number; /** How far the box is turned around its own middle. */ turn?: number }[]
  /** Solid lines, for a model that is not a box. */
  walls?: [number, number, number, number][]
  /** Models made for one outline know their place on the map. */
  at?: [number, number]
}
export const CARDS = data as unknown as Record<string, Card>

/** One model standing in the city. scale is its width, height and depth. */
export type Unit = { card: string; look: number; x: number; z: number; turn: number; scale: [number, number, number] }

/** From a place on the plot to a place in the city. */
export function placeOn(unit: Unit, x: number, z: number): [number, number] {
  const [px, pz] = [x * unit.scale[0], z * unit.scale[2]]
  const [c, s] = [Math.cos(unit.turn), Math.sin(unit.turn)]
  return [unit.x + px * c + pz * s, unit.z - px * s + pz * c]
}
