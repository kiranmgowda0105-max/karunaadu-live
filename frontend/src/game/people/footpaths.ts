// Where people can walk: a line along both sides of every road. No graphics, so it can be tested alone.
import { EDGES, NODE_SIZE, nearestRoad, NODES, roadGap, type Edge } from '../world/network.ts'
import { groundHeight, KERB } from '../world/plan.ts'

/** side 1 is on the left when going from a to b. forward means walking from a to b. */
export type Stroll = { edge: Edge; side: 1 | -1; forward: boolean }

/** How far from the kerb people walk. */
export const WALK_LINE = 1.85

const AROUND: { edge: Edge; forward: boolean; angle: number }[][] = NODES.map(() => [])
for (const edge of EDGES) {
  const [a, a2, b2, b] = [edge.points[0], edge.points[1], edge.points.at(-2)!, edge.points.at(-1)!]
  AROUND[edge.a].push({ edge, forward: true, angle: Math.atan2(a2[1] - a[1], a2[0] - a[0]) })
  AROUND[edge.b].push({ edge, forward: false, angle: Math.atan2(b2[1] - b[1], b2[0] - b[0]) })
}
for (const list of AROUND) list.sort((one, two) => one.angle - two.angle)

/** The place on the footpath, this many metres after corner a. */
export function onFootpath({ edge, side }: Stroll, along: number, out = WALK_LINE) {
  let left = Math.max(0, Math.min(edge.length, along))
  for (let i = 1; i < edge.points.length; i++) {
    const [[x1, z1], [x2, z2]] = [edge.points[i - 1], edge.points[i]]
    const length = Math.hypot(x2 - x1, z2 - z1)
    if (left <= length || i === edge.points.length - 1) {
      const [dx, dz] = [(x2 - x1) / length, (z2 - z1) / length]
      const reach = (edge.half + out) * side
      return { x: x1 + dx * left + dz * reach, z: z1 + dz * left - dx * reach, dx, dz }
    }
    left -= length
  }
  throw new Error('A road without length')
}

/** The part of a footpath between the two corners. */
export function reachOf(edge: Edge): [number, number] {
  const most = edge.length * 0.42
  return [Math.min(most, NODE_SIZE[edge.a] + 2.2), edge.length - Math.min(most, NODE_SIZE[edge.b] + 2.2)]
}

const good = new Map<string, boolean>()
/** Some road sides have no footpath, such as the gap between two halves of a wide road. */
export function walkable(stroll: Stroll) {
  const key = `${stroll.edge.id} ${stroll.side}`
  let answer = good.get(key)
  if (answer === undefined) {
    const [from, to] = reachOf(stroll.edge)
    answer = true
    let [places, onRoad] = [0, 0]
    for (let s = from; s <= to && answer; s += 3) {
      const { x, z } = onFootpath(stroll, s)
      answer = roadGap(x, z) > 1
      places++
      if (groundHeight(x, z) < KERB) onRoad++
    }
    // A rounded street corner is fine. A strip that is drawn as road all along is not.
    if (onRoad > places * 0.25) answer = false
    good.set(key, answer)
  }
  return answer
}

function staysOff(from: Stroll, to: Stroll) {
  const end = onFootpath(from, reachOf(from.edge)[from.forward ? 1 : 0])
  const begin = onFootpath(to, reachOf(to.edge)[to.forward ? 0 : 1])
  return [0.25, 0.5, 0.75].every((t) => roadGap(end.x + (begin.x - end.x) * t, end.z + (begin.z - end.z) * t) > -0.5)
}

/** Around the corner without crossing a road: the next road on the same side as you. */
export function aroundCorner(stroll: Stroll): Stroll {
  const node = stroll.forward ? stroll.edge.b : stroll.edge.a
  const list = AROUND[node]
  const here = list.findIndex(({ edge, forward }) => edge === stroll.edge && forward !== stroll.forward)
  const left = stroll.forward ? stroll.side : -stroll.side
  const next = list[(here + left + list.length) % list.length]
  const following: Stroll = { edge: next.edge, forward: next.forward, side: (next.forward ? left : -left) as 1 | -1 }
  // Nothing to walk on there, or the way around would cross the road, so turn back.
  return next.edge !== stroll.edge && walkable(following) && staysOff(stroll, following) ? following : { ...stroll, forward: !stroll.forward }
}

/** A random piece of footpath about this far away. */
export function findStroll(x: number, z: number, near: number, far: number, random = Math.random): { stroll: Stroll; along: number } | null {
  for (let tries = 0; tries < 40; tries++) {
    const angle = random() * Math.PI * 2
    const distance = near + random() * (far - near)
    const road = nearestRoad(x + Math.cos(angle) * distance, z + Math.sin(angle) * distance)
    if (!road) continue
    const stroll: Stroll = { edge: road.edge, side: random() < 0.5 ? 1 : -1, forward: random() < 0.5 }
    const [from, to] = reachOf(road.edge)
    if (to - from < 4 || !walkable(stroll)) continue
    const along = Math.min(to, Math.max(from, road.along))
    const at = onFootpath(stroll, along)
    if (Math.hypot(at.x - x, at.z - z) >= near) return { stroll, along }
  }
  return null
}
