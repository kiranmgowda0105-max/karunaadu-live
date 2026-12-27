// The loops that traffic drives around. No graphics, so it can be tested alone.

/** India drives on the left, so this is how far left of the middle of the road traffic keeps. */
export const LANE = 3.1
const CORNER = 5

export type Loop = { west: number; east: number; north: number; south: number; clockwise: boolean }
export type Spot = { x: number; z: number; heading: number }

/** Blocks of roads that vehicles go around. The numbers are road positions from the plan. */
export const LOOPS: Loop[] = [
  { west: -80, east: 80, north: 0, south: 160, clockwise: true },
  { west: 170, east: 350, north: 0, south: 160, clockwise: true },
  { west: 80, east: 430, north: 80, south: 160, clockwise: false },
  { west: -410, east: -170, north: 0, south: 160, clockwise: true },
  { west: -330, east: -80, north: 80, south: 160, clockwise: false },
  { west: 170, east: 430, north: 250, south: 410, clockwise: true },
  { west: 170, east: 350, north: 330, south: 490, clockwise: false },
  { west: 170, east: 430, north: 490, south: 700, clockwise: true },
  { west: 0, east: 170, north: 160, south: 330, clockwise: false },
]

/** A closed path, walked one metre at a time, with rounded corners. */
export class Route {
  readonly length: number
  private readonly spots: Spot[] = []

  constructor({ west, east, north, south, clockwise }: Loop) {
    // Keeping left puts clockwise traffic on the outer lane, and the other way on the inner lane.
    const shift = clockwise ? LANE : -LANE
    const [w, e, n, s] = [west - shift, east + shift, north - shift, south + shift]
    const corners = [[w, s], [w, n], [e, n], [e, s]]
    if (!clockwise) corners.reverse()

    const points: [number, number][] = []
    corners.forEach(([x, z], i) => {
      const [px, pz] = corners[(i + 3) % 4]
      const [qx, qz] = corners[(i + 1) % 4]
      const [inX, inZ] = [Math.sign(x - px), Math.sign(z - pz)]
      const [outX, outZ] = [Math.sign(qx - x), Math.sign(qz - z)]
      const straight = Math.abs(x - px) + Math.abs(z - pz) - CORNER * 2
      for (let a = 0; a < straight; a++) points.push([px + inX * (CORNER + a), pz + inZ * (CORNER + a)])
      for (let a = 0; a <= 8; a++) {
        // A smooth curve from the end of one side to the start of the next.
        const t = a / 8
        const [back, on] = [(1 - t) ** 2 * CORNER, t ** 2 * CORNER]
        points.push([x - inX * back + outX * on, z - inZ * back + outZ * on])
      }
    })

    // Re-space the points evenly, so speed stays the same around corners.
    let carried = 0
    for (let i = 0; i < points.length; i++) {
      const [x0, z0] = points[i]
      const [x1, z1] = points[(i + 1) % points.length]
      const gap = Math.hypot(x1 - x0, z1 - z0)
      if (gap === 0) continue
      const heading = Math.atan2(-(x1 - x0), -(z1 - z0))
      for (; carried < gap; carried += 1) this.spots.push({ x: x0 + ((x1 - x0) * carried) / gap, z: z0 + ((z1 - z0) * carried) / gap, heading })
      carried -= gap
    }
    this.length = this.spots.length
  }

  at(distance: number): Spot {
    const place = ((distance % this.length) + this.length) % this.length
    const a = this.spots[Math.floor(place)]
    const b = this.spots[(Math.floor(place) + 1) % this.length]
    const t = place % 1
    const turn = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading))
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: a.heading + turn * t }
  }
}

export type Thing = { x: number; z: number; r: number }

/** How many metres are free in front, looking along a narrow strip. */
export function gapAhead(me: Spot, halfWidth: number, things: Thing[], reach: number) {
  const [forwardX, forwardZ] = [-Math.sin(me.heading), -Math.cos(me.heading)]
  let gap = reach
  for (const thing of things) {
    const dx = thing.x - me.x
    const dz = thing.z - me.z
    if (Math.abs(dx) > reach + 5 || Math.abs(dz) > reach + 5) continue
    const ahead = dx * forwardX + dz * forwardZ
    const beside = Math.abs(dx * forwardZ - dz * forwardX)
    if (ahead > 0 && beside < halfWidth + thing.r + 0.25) gap = Math.min(gap, ahead - thing.r)
  }
  return gap
}
