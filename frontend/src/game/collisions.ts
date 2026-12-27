// Everything solid in the city, and the maths for not going through it. No graphics here.

/** Things to bump into: boxes (buildings) and circles (trees, poles, vehicles). */
export type Obstacle =
  | { kind: 'box'; minX: number; maxX: number; minZ: number; maxZ: number; height?: number }
  | { kind: 'circle'; x: number; z: number; r: number }

export type Push = { x: number; z: number; depth: number }

const CELL = 20
const REACH = 22

/**
 * A city has thousands of obstacles, and checking all of them 60 times a second is slow.
 * So the map is cut into squares, and each square remembers only what is near it.
 */
export class ObstacleGrid {
  private readonly cells = new Map<string, Obstacle[]>()

  constructor(obstacles: Obstacle[]) {
    for (const o of obstacles) {
      const [minX, maxX, minZ, maxZ] =
        o.kind === 'box' ? [o.minX, o.maxX, o.minZ, o.maxZ] : [o.x - o.r, o.x + o.r, o.z - o.r, o.z + o.r]
      for (let cx = cell(minX - REACH); cx <= cell(maxX + REACH); cx++) {
        for (let cz = cell(minZ - REACH); cz <= cell(maxZ + REACH); cz++) {
          const key = `${cx},${cz}`
          const list = this.cells.get(key)
          if (list) list.push(o)
          else this.cells.set(key, [o])
        }
      }
    }
  }

  /** Everything within about 20 metres. */
  near(x: number, z: number): Obstacle[] {
    return this.cells.get(`${cell(x)},${cell(z)}`) ?? []
  }
}

function cell(value: number) {
  return Math.floor(value / CELL)
}

/** How far, and in which direction, a circle must move to stop touching an obstacle. */
export function overlap(x: number, z: number, r: number, o: Obstacle): Push | null {
  const nearestX = o.kind === 'box' ? clamp(x, o.minX, o.maxX) : o.x
  const nearestZ = o.kind === 'box' ? clamp(z, o.minZ, o.maxZ) : o.z
  const reach = o.kind === 'box' ? r : r + o.r
  const dx = x - nearestX
  const dz = z - nearestZ
  if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) return null
  const distance = Math.hypot(dx, dz)
  if (distance >= reach) return null
  if (distance > 0.0001) return { x: dx / distance, z: dz / distance, depth: reach - distance }
  if (o.kind === 'circle') return { x: 1, z: 0, depth: reach }

  // The centre is inside the box, so leave through the closest side.
  const sides = [
    { x: -1, z: 0, depth: x - o.minX + r },
    { x: 1, z: 0, depth: o.maxX - x + r },
    { x: 0, z: -1, depth: z - o.minZ + r },
    { x: 0, z: 1, depth: o.maxZ - z + r },
  ]
  return sides.reduce((best, side) => (side.depth < best.depth ? side : best))
}

type Point = { x: number; y: number; z: number }

/**
 * Looks from one point to another. Returns how much of the way is clear (1 = all of it).
 * The camera uses this so it never ends up inside a building.
 */
export function clearShare(from: Point, to: Point, obstacles: Obstacle[], margin: number) {
  let clear = 1
  for (const o of obstacles) {
    if (o.kind !== 'box') continue
    let enter = 0
    let leave = 1
    const sides: [number, number, number, number][] = [
      [from.x, to.x, o.minX - margin, o.maxX + margin],
      [from.y, to.y, -1, (o.height ?? 50) + margin],
      [from.z, to.z, o.minZ - margin, o.maxZ + margin],
    ]
    for (const [a, b, min, max] of sides) {
      const change = b - a
      if (Math.abs(change) < 1e-6) {
        if (a < min || a > max) leave = -1
        continue
      }
      const t1 = (min - a) / change
      const t2 = (max - a) / change
      enter = Math.max(enter, Math.min(t1, t2))
      leave = Math.min(leave, Math.max(t1, t2))
    }
    if (enter < leave) clear = Math.min(clear, enter)
  }
  return clear
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}
