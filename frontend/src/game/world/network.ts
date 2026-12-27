// The road network, read from the map files. No graphics, so tests and traffic can use it too.
import data from '../map/network.json' with { type: 'json' }

export type Point = [number, number]
export type RoadName = { english: string; kannada: string }
/** A road between two corners. half is half its width. One-way roads run from a to b. */
export type Edge = { id: number; a: number; b: number; half: number; oneway: boolean; name: RoadName; points: Point[]; length: number }
/** A direction you may drive a road in. */
export type Way = { edge: Edge; forward: boolean }

/** The files keep decimetres in one long list, which is much smaller than metres in pairs. */
export function unpack(flat: number[]): Point[] {
  const points: Point[] = []
  for (let i = 0; i < flat.length; i += 2) points.push([flat[i] / 10, flat[i + 1] / 10])
  return points
}

export const NODES = unpack(data.nodes)
export const LAND = unpack(data.land)
const names: RoadName[] = data.names.map((name) => {
  const [english, kannada = ''] = name.split('|')
  return { english, kannada }
})

export const EDGES: Edge[] = (data.edges as [number, number, number, number, number, number[]][]).map(([a, b, half, oneway, name, middle], id) => {
  const points = [NODES[a], ...unpack(middle), NODES[b]]
  let length = 0
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
  return { id, a, b, half: half / 10, oneway: oneway === 1, name: names[name], points, length }
})

/** Every way you may leave each corner. */
export const EXITS: Way[][] = NODES.map(() => [])
/** The widest road at each corner. Markings and lamps keep clear of it. */
export const NODE_SIZE: number[] = NODES.map(() => 0)
for (const edge of EDGES) {
  EXITS[edge.a].push({ edge, forward: true })
  if (!edge.oneway) EXITS[edge.b].push({ edge, forward: false })
  for (const node of [edge.a, edge.b]) NODE_SIZE[node] = Math.max(NODE_SIZE[node], edge.half)
}

type Piece = { edge: Edge; x1: number; z1: number; x2: number; z2: number; before: number }
const CELL = 24
const REACH = 16
const cells = new Map<string, Piece[]>()
const cell = (value: number) => Math.floor(value / CELL)

for (const edge of EDGES) {
  let before = 0
  for (let i = 1; i < edge.points.length; i++) {
    const [[x1, z1], [x2, z2]] = [edge.points[i - 1], edge.points[i]]
    const piece = { edge, x1, z1, x2, z2, before }
    before += Math.hypot(x2 - x1, z2 - z1)
    for (let cx = cell(Math.min(x1, x2) - REACH); cx <= cell(Math.max(x1, x2) + REACH); cx++) {
      for (let cz = cell(Math.min(z1, z2) - REACH); cz <= cell(Math.max(z1, z2) + REACH); cz++) {
        const key = `${cx},${cz}`
        const list = cells.get(key)
        if (list) list.push(piece)
        else cells.set(key, [piece])
      }
    }
  }
}

export type OnRoad = { edge: Edge; x: number; z: number; dx: number; dz: number; along: number; gap: number }

/** The closest road. gap is the distance to its kerb: less than 0 means you are on it. Null when none is near. */
export function nearestRoad(x: number, z: number): OnRoad | null {
  let best: OnRoad | null = null
  for (const p of cells.get(`${cell(x)},${cell(z)}`) ?? []) {
    const [ex, ez] = [p.x2 - p.x1, p.z2 - p.z1]
    const length = Math.hypot(ex, ez) || 1
    const t = Math.min(1, Math.max(0, ((x - p.x1) * ex + (z - p.z1) * ez) / (length * length)))
    const [px, pz] = [p.x1 + ex * t, p.z1 + ez * t]
    const gap = Math.hypot(x - px, z - pz) - p.edge.half
    if (!best || gap < best.gap) best = { edge: p.edge, x: px, z: pz, dx: ex / length, dz: ez / length, along: p.before + length * t, gap }
  }
  return best
}

export function roadGap(x: number, z: number) {
  return nearestRoad(x, z)?.gap ?? REACH
}

/** Walks along a line. Calls back every few metres with the place and the direction. */
export function walkLine(points: Point[], start: number, every: number, visit: (x: number, z: number, dx: number, dz: number, along: number) => void) {
  let next = start
  let before = 0
  for (let i = 1; i < points.length; i++) {
    const [[x1, z1], [x2, z2]] = [points[i - 1], points[i]]
    const length = Math.hypot(x2 - x1, z2 - z1)
    const [dx, dz] = [(x2 - x1) / length, (z2 - z1) / length]
    while (next <= before + length) {
      const t = next - before
      visit(x1 + dx * t, z1 + dz * t, dx, dz, next)
      next += every
    }
    before += length
  }
}
