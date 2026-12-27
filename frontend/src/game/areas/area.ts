import type { CityKit } from '../world/kit.ts'
import type { Side } from '../world/plan.ts'

/** Every area file exports one of these. */
export type AreaBuilder = (kit: CityKit) => void

/** The direction from a footpath towards its road. */
export function toRoad(side: Side): [number, number] {
  return { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] }[side] as [number, number]
}
