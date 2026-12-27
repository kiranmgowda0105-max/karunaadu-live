// Traffic lights: where they are, and which colour they show. No graphics, so it can be tested alone.
import { EDGES, NODE_SIZE, NODES, type Way } from './world/network.ts'

export type Light = 'green' | 'amber' | 'red'
/** One crossing. Wide roads meet in several corners close together, and those share their lights. */
type Junction = { nodes: number[]; axis: number; offset: number }

const GREEN = 11
const AMBER = 2.5
const HALF = GREEN + AMBER
const BIG_ROAD = 4
const TOGETHER = 34

const armsOf = (node: number) => EDGES.filter((edge) => edge.a === node || edge.b === node)
const busy = NODES.map((_, node) => {
  const arms = armsOf(node)
  return arms.length >= 3 && arms.filter((edge) => edge.half >= BIG_ROAD).length >= 2
})

/** The direction a road has when it reaches its last corner. */
function arrival({ edge, forward }: Way) {
  const points = edge.points
  const [from, to] = forward ? [points.at(-2)!, points.at(-1)!] : [points[1], points[0]]
  return Math.atan2(to[0] - from[0], to[1] - from[1])
}

const junctionOf = new Map<number, Junction>()
for (let start = 0; start < NODES.length; start++) {
  if (!busy[start] || junctionOf.has(start)) continue
  const junction: Junction = { nodes: [], axis: 0, offset: (start * 7.3) % (HALF * 2) }
  const open = [start]
  while (open.length) {
    const node = open.pop()!
    if (junctionOf.has(node)) continue
    junctionOf.set(node, junction)
    junction.nodes.push(node)
    for (const edge of armsOf(node)) {
      const other = edge.a === node ? edge.b : edge.a
      if (edge.length < TOGETHER && busy[other]) open.push(other)
    }
  }
  // The widest road from outside decides which direction is "main".
  const outer = junction.nodes.flatMap((node) => armsOf(node).map((edge) => ({ edge, forward: edge.b === node })))
    .filter((way) => !inside(way))
    .sort((a, b) => b.edge.half - a.edge.half)
  if (outer.length) junction.axis = arrival(outer[0])
}

function inside({ edge }: Way) {
  const junction = junctionOf.get(edge.a)
  return junction !== undefined && junction === junctionOf.get(edge.b)
}

/** Seconds on the clock of the world, so everyone in the room sees nearly the same light. */
export const signalClock = () => Date.now() / 1000

/** The light at the end of this road, or null when that corner has none. */
export function lightFor(way: Way, seconds: number): Light | null {
  const junction = junctionOf.get(way.forward ? way.edge.b : way.edge.a)
  if (!junction || inside(way)) return null
  const across = Math.abs(Math.cos(arrival(way) - junction.axis)) < 0.7
  const time = (seconds + junction.offset + (across ? HALF : 0)) % (HALF * 2)
  return time < GREEN ? 'green' : time < HALF ? 'amber' : 'red'
}

export type Post = { way: Way; x: number; z: number; heading: number }

/** Every road that ends at a light, with the place of its pole: on the left, just before the crossing. */
export const SIGNAL_POSTS: Post[] = EDGES.flatMap((edge) => [true, false].flatMap((forward): Post[] => {
  const way = { edge, forward }
  if ((edge.oneway && !forward) || lightFor(way, 0) === null) return []
  const heading = arrival(way)
  const [x, z] = NODES[forward ? edge.b : edge.a]
  const [dx, dz] = [Math.sin(heading), Math.cos(heading)]
  const back = Math.min(edge.length * 0.36, NODE_SIZE[forward ? edge.b : edge.a] + 1.5)
  const out = edge.half + 0.55
  return [{ way, x: x - dx * back + dz * out, z: z - dz * back - dx * out, heading: Math.atan2(-dx, -dz) }]
}))
