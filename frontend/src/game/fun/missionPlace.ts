// Finds a good place in the city for a mission. No graphics, so it can be tested alone.
import { findStroll, onFootpath, reachOf, walkable, type Stroll } from '../people/footpaths.ts'
import { EDGES, EXITS, NODE_SIZE, type Point, type Way } from '../world/network.ts'

export type Direction = 'dir-left' | 'dir-right' | 'dir-straight'
/** A road away from the corner, and the spot on it where the player must arrive. */
export type Exit = { direction: Direction; x: number; z: number }
export type Corner = { spot: { x: number; z: number; heading: number }; /** Looking at the corner. */ heading: number; exits: Exit[] }

const BEYOND = 13

/** Which way you turn, coming along one road and leaving on another. */
function turn(from: number, to: number): Direction | null {
  const angle = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  if (Math.abs(angle) < 0.6) return 'dir-straight'
  if (angle > 0.85 && angle < 2.3) return 'dir-left'
  if (angle < -0.85 && angle > -2.3) return 'dir-right'
  return null // Too sharp or too slight to describe in one word.
}

/** The point this far along a road, and the heading there. */
function pointOn({ edge, forward }: Way, metres: number) {
  const points = forward ? edge.points : edge.points.toReversed()
  let left = metres
  for (let i = 1; i < points.length; i++) {
    const [[x1, z1], [x2, z2]] = [points[i - 1], points[i]]
    const length = Math.hypot(x2 - x1, z2 - z1)
    if (left <= length || i === points.length - 1) {
      const t = Math.min(1, left / length)
      return { x: x1 + (x2 - x1) * t, z: z1 + (z2 - z1) * t, heading: Math.atan2(x1 - x2, z1 - z2) }
    }
    left -= length
  }
  throw new Error('A road without length')
}

/** Every road at a corner, also the ones that vehicles may only come out of. People walk both ways. */
const LEAVING: Way[][] = EXITS.map(() => [])
for (const edge of EDGES) {
  LEAVING[edge.a].push({ edge, forward: true })
  LEAVING[edge.b].push({ edge, forward: false })
}

/** Someone standing just before the end of this road, if one word is enough to describe each way on. */
export function cornerAt(way: Way): Corner | null {
  const { edge, forward } = way
  const node = forward ? edge.b : edge.a
  const [from, to] = reachOf(edge)
  if (to - from < 8) return null
  const stroll: Stroll = { edge, side: forward ? 1 : -1, forward }
  if (!walkable(stroll)) return null
  const spot = onFootpath(stroll, forward ? to - 1 : from + 1, 1.1)
  const heading = Math.atan2(-spot.dx, -spot.dz) + (forward ? 0 : Math.PI)
  const exits: Exit[] = []
  for (const next of LEAVING[node]) {
    if (next.edge === edge) continue
    const far = NODE_SIZE[node] + BEYOND
    if (next.edge.length < far + 4) return null
    const at = pointOn(next, far)
    const [cx, cz] = next.forward ? next.edge.points[0] : next.edge.points.at(-1)!
    const direction = turn(heading, pointOn(next, 4).heading)
    // A road that bends away at once would make the answer a riddle.
    if (!direction || direction !== turn(heading, Math.atan2(cx - at.x, cz - at.z)) || exits.some((exit) => exit.direction === direction)) return null
    exits.push({ direction, x: at.x, z: at.z })
  }
  // They look at the road, so the player can stand in front of them.
  return exits.length >= 2 ? { spot: { x: spot.x, z: spot.z, heading: heading - Math.PI / 2 }, heading, exits } : null
}

/** The closest good corner that is not right here. needs is a direction that must exist. */
export function findCorner(x: number, z: number, needs: string | null = null): Corner | null {
  let best: { corner: Corner; far: number } | null = null
  for (const edge of EDGES) {
    for (const forward of [true, false]) {
      const [ex, ez]: Point = forward ? edge.points.at(-1)! : edge.points[0]
      const far = Math.abs(Math.hypot(ex - x, ez - z) - 60) // About 60 metres away is best.
      if (best && far >= best.far) continue
      const corner = cornerAt({ edge, forward })
      if (corner && (!needs || corner.exits.some((exit) => exit.direction === needs))) best = { corner, far }
    }
  }
  return best?.corner ?? null
}

/** Somewhere on a footpath nearby, at the edge, looking at the road. */
export function findFootpath(x: number, z: number, free: (x: number, z: number) => boolean) {
  for (let tries = 0; tries < 30; tries++) {
    const found = findStroll(x, z, 35, 75)
    if (!found) continue
    const at = onFootpath(found.stroll, found.along, 0.9)
    if (!free(at.x, at.z)) continue
    // Left of a to b is side 1, and the road is on the other side of them.
    return { x: at.x, z: at.z, heading: Math.atan2(-at.dx, -at.dz) - (Math.PI / 2) * found.stroll.side }
  }
  return null
}
