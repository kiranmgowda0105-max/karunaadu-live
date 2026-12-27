import type { VehicleKind } from './driving.ts'
import type { AreaId } from './world/plan.ts'

/**
 * Everything other players need to know to draw you in their city.
 * This is the only thing the multiplayer code should read. It holds plain values,
 * so JSON.stringify(state) is ready to send.
 */
export type PlayerState = {
  /** Metres. x grows to the east, y is up, z grows to the south. */
  x: number
  y: number
  z: number
  /** Radians. 0 faces north, and turning left makes it grow. Always from -PI to PI. */
  heading: number
  mode: 'walking' | 'driving'
  /** What they are driving, or null when walking. */
  vehicle: VehicleKind | null
  /** Metres per second. Negative means reversing. */
  speed: number
  area: AreaId
}

/** Brings any angle into -PI to PI, however many times the player has turned around. */
export function tidyAngle(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

/** Three decimals is a millimetre: precise enough, and shorter to send. */
export function round(value: number) {
  return Math.round(value * 1000) / 1000 || 0
}
