import type { SpotList } from './messages.ts'

export type Spot = { x: number; z: number; heading: number; speed: number }
type Timed = Spot & { at: number }

/** We draw other players slightly in the past, so there is nearly always a newer position to move towards. */
const DELAY = 150
/** Further than this in one update means a jump on the map, not driving. */
const JUMP = 25
const PAUSE = 250

/** Turns 10 positions a second into smooth movement for one player. */
export class SpotTrack {
  private spots: Timed[] = []

  add([, x, z, heading, speed]: SpotList, now: number) {
    const last = this.spots.at(-1)
    if (last && Math.hypot(x - last.x, z - last.z) > JUMP) this.spots = []
    // They stood still for a while, so the movement starts just now, not at their last message.
    else if (last && now - last.at > PAUSE) this.spots.push({ ...last, at: now - 100 })
    this.spots.push({ x, z, heading, speed, at: now })
    if (this.spots.length > 12) this.spots.shift()
  }

  /** Where to draw the player now: between the two positions on either side of the delayed time. */
  at(now: number): Spot {
    const time = now - DELAY
    const newest = this.spots.at(-1)!
    if (time >= newest.at) return { ...newest, speed: now - newest.at > 600 ? 0 : newest.speed }
    const next = this.spots.findIndex((spot) => spot.at > time)
    if (next <= 0) return this.spots[0]
    const [a, b] = [this.spots[next - 1], this.spots[next]]
    const share = (time - a.at) / (b.at - a.at)
    // Turn the short way round: from 350 to 10 degrees is 20, not 340.
    const turn = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading))
    return {
      x: a.x + (b.x - a.x) * share,
      z: a.z + (b.z - a.z) * share,
      heading: a.heading + turn * share,
      speed: a.speed + (b.speed - a.speed) * share,
    }
  }
}
