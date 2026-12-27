import type { CityKit } from './kit.ts'
import { BLOCKS, BREAKER_HEIGHT, EDGE, KERB, ROAD_END, ROAD_TOP, ROADS, SPEED_BREAKERS, type Block, type Road } from './plan.ts'

const PAINT = 0xe9dcc4
const PIECE = 40

/** Roads, lane marks, crossings, footpaths and the hedge around the world. */
export function buildGround(kit: CityKit) {
  for (const r of ROADS) {
    // Cut into pieces, so far pieces can be hidden.
    const [from, to] = [r.from - ROAD_END, r.to + ROAD_END]
    // Tiny height steps stop two roads flickering where they cross.
    const top = ROAD_TOP - (r.axis === 'x' ? 0 : 0.006)
    for (let a = from; a < to; a += PIECE) {
      const length = Math.min(PIECE, to - a)
      strip(kit, r, a + length / 2, 0, length, r.half * 2, top)
    }
    marks(kit, r)
  }

  for (const b of BLOCKS) {
    const [w, d] = [b.maxX - b.minX, b.maxZ - b.minZ]
    const [cx, cz] = [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2]
    kit.add('paving', 'box', cx, 0, cz, w, KERB, d, 0xd8c3a5)
    // Kerb stones, painted light, around the edge.
    for (const side of [-1, 1]) {
      kit.add('plain', 'box', cx, 0, cz + side * (d / 2 - 0.12), w, KERB + 0.03, 0.26, 0xe9dfcf)
      kit.add('plain', 'box', cx + side * (w / 2 - 0.12), 0, cz, 0.26, KERB + 0.03, d, 0xe9dfcf)
    }
  }

  for (const b of BLOCKS) drains(kit, b)
  repairs(kit)

  for (const { x, z, axis } of SPEED_BREAKERS) {
    const road = ROADS.find((r) => r.axis === axis && r.at === (axis === 'x' ? x : z))!
    const along = axis === 'x' ? z : x
    for (let i = -3; i <= 3; i++) {
      // Seven thin slices make a smooth hump, painted in yellow and black.
      const h = ROAD_TOP + BREAKER_HEIGHT * Math.cos((i / 3.6) * (Math.PI / 2))
      for (let side = -road.half + 0.5; side < road.half; side += 1) {
        strip(kit, road, along + i * 0.3, side, 0.31, 1, h, Math.round(side + road.half) % 2 ? 0xe2b93b : 0x3a343c, 'plain')
      }
    }
  }
  hedges(kit)
}

/** A flat rectangle on a road. along and side are measured from the road's own centre line. */
function strip(kit: CityKit, r: Road, along: number, side: number, length: number, width: number, height: number, color = 0xffffff, material: 'road' | 'plain' = 'road') {
  if (r.axis === 'x') kit.add(material, 'box', r.at + side, 0, along, width, height, length, color)
  else kit.add(material, 'box', along, 0, r.at + side, length, height, width, color)
}

function marks(kit: CityKit, r: Road) {
  const crossings = ROADS.filter((other) => other.axis !== r.axis && r.at >= other.from - 1 && r.at <= other.to + 1 && other.at >= r.from && other.at <= r.to)
  const clear = (along: number, room: number) => crossings.every((c) => Math.abs(c.at - along) > c.half + room)
  const top = ROAD_TOP + 0.012
  for (let a = r.from + 3; a < r.to; a += 6) if (clear(a, 5)) strip(kit, r, a, 0, 2.6, 0.18, top, PAINT, 'plain')
  if (r.half > 6) {
    // Solid lines near the edges of main roads
    for (let a = r.from + 5; a < r.to; a += 10) if (clear(a, 5)) for (const side of [-1, 1]) strip(kit, r, a, side * (r.half - 0.7), 10, 0.12, top, PAINT, 'plain')
    for (const c of crossings) {
      for (const way of [-1, 1]) {
        const a = c.at + way * (c.half + 2.6)
        if (a < r.from || a > r.to) continue
        for (let side = -r.half + 0.9; side < r.half - 0.3; side += 1.5) strip(kit, r, a, side, 2.8, 0.75, top + 0.004, PAINT, 'plain')
      }
    }
  }
}

/** The hedge at the edge of the world, so nobody drives off the map. */
function hedges(kit: CityKit) {
  EDGE.forEach(([x0, z0], i) => {
    const [x1, z1] = EDGE[(i + 1) % EDGE.length]
    const [w, d] = [Math.abs(x1 - x0) + 2, Math.abs(z1 - z0) + 2]
    kit.wall((x0 + x1) / 2, (z0 + z1) / 2, w, d, 2.2)
    const steps = Math.ceil(Math.max(w, d) / 30)
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps
      kit.add('plain', 'box', x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, x0 === x1 ? 2 : w / steps, 2.1, x0 === x1 ? d / steps : 2, 0x557f45)
    }
  })
}

/** Covered drains run beside the kerb, with a gap between the slabs. */
function drains(kit: CityKit, b: Block) {
  const slab = (x: number, z: number, w: number, d: number) => kit.add('plain', 'box', x, 0, z, w, KERB + 0.025, d, kit.pick([0xb3a593, 0xbfb09c, 0xa89a89]))
  const inset = 2.2
  for (const side of b.streets) {
    const alongX = side === 'north' || side === 'south'
    const [from, to] = alongX ? [b.minX + 3.5, b.maxX - 3.5] : [b.minZ + 3.5, b.maxZ - 3.5]
    const line = { north: b.minZ + inset, south: b.maxZ - inset, west: b.minX + inset, east: b.maxX - inset }[side]
    const middle = (from + to) / 2
    if (alongX) kit.add('plain', 'box', middle, 0, line, to - from, KERB + 0.012, 0.8, 0x39323a)
    else kit.add('plain', 'box', line, 0, middle, 0.8, KERB + 0.012, to - from, 0x39323a)
    for (let a = from + 1; a < to - 0.5; a += 2) if (alongX) slab(a, line, 1.88, 0.7)
    else slab(line, a, 0.7, 1.88)
  }
}

/** Darker patches where the road was dug up, and a few potholes near the edges. */
function repairs(kit: CityKit) {
  for (const r of ROADS) {
    for (let a = r.from + 12; a < r.to - 6; a += kit.between(18, 46)) {
      const side = kit.between(-r.half + 1.6, r.half - 1.6)
      if (kit.random() < 0.62) {
        strip(kit, r, a, side, kit.between(1.5, 5), kit.between(1, 2.4), ROAD_TOP + 0.005, kit.pick([0xc4bec6, 0xd4ced4, 0xb8b2ba]))
      } else {
        const [x, z] = r.axis === 'x' ? [r.at + side, a] : [a, r.at + side]
        const size = kit.between(0.5, 1)
        kit.add('road', 'cylinder', x, 0, z, size * 1.35, ROAD_TOP + 0.006, size, 0xe3d6cc, kit.random() * 3)
        kit.add('road', 'cylinder', x + 0.05, 0, z, size, ROAD_TOP + 0.009, size * 0.7, 0x86797c, kit.random() * 3)
      }
    }
  }
}
