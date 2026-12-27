import type { CityKit } from './kit.ts'
import { BLOCKS, BREAKER_HEIGHT, EDGE, KERB, ROAD_TOP, ROADS, SPEED_BREAKERS, type Road } from './plan.ts'

const PAINT = 0xe9dcc4
const PIECE = 40

/** Roads, lane marks, crossings, footpaths and the hedge around the world. */
export function buildGround(kit: CityKit) {
  for (const r of ROADS) {
    // Cut into pieces, so far pieces can be hidden.
    const [from, to] = [r.from - r.half, r.to + r.half]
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
function strip(kit: CityKit, r: Road, along: number, side: number, length: number, width: number, height: number, color = 0x57505b, material: 'road' | 'plain' | 'paving' = 'road') {
  if (r.axis === 'x') kit.add(material, 'box', r.at + side, 0, along, width, height, length, color)
  else kit.add(material, 'box', along, 0, r.at + side, length, height, width, color)
}

function marks(kit: CityKit, r: Road) {
  const crossings = ROADS.filter((other) => other.axis !== r.axis && r.at >= other.from - 1 && r.at <= other.to + 1 && other.at >= r.from && other.at <= r.to)
  const clear = (along: number, room: number) => crossings.every((c) => Math.abs(c.at - along) > c.half + room)
  const top = ROAD_TOP + 0.012
  for (let a = r.from + 3; a < r.to; a += 6) if (clear(a, 5)) strip(kit, r, a, 0, 2.6, 0.18, top, PAINT, 'paving')
  if (r.half > 6) {
    // Solid lines near the edges of main roads
    for (let a = r.from + 5; a < r.to; a += 10) if (clear(a, 5)) for (const side of [-1, 1]) strip(kit, r, a, side * (r.half - 0.7), 10, 0.12, top, PAINT, 'paving')
    for (const c of crossings) {
      for (const way of [-1, 1]) {
        const a = c.at + way * (c.half + 2.6)
        if (a < r.from || a > r.to) continue
        for (let side = -r.half + 0.9; side < r.half - 0.3; side += 1.5) strip(kit, r, a, side, 2.8, 0.75, top + 0.004, PAINT, 'paving')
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
