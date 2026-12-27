// Everything solid in the city, and the maths for not going through it. No graphics here.

/** Things to bump into: walls (one straight side of a building), boxes and circles (trees, poles, vehicles). */
export type Obstacle =
  | { kind: 'box'; minX: number; maxX: number; minZ: number; maxZ: number; height?: number }
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'wall'; x1: number; z1: number; x2: number; z2: number; height?: number }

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
    for (const _ of this.add(obstacles)) continue
  }

  /** Adds more things, a few hundred at a time so the game stays smooth. */
  *add(obstacles: Obstacle[]): Generator<void> {
    let count = 0
    for (const o of obstacles) {
      if (++count % 200 === 0) yield
      const [minX, maxX, minZ, maxZ] = boundsOf(o)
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

export function boundsOf(o: Obstacle): [number, number, number, number] {
  if (o.kind === 'box') return [o.minX, o.maxX, o.minZ, o.maxZ]
  if (o.kind === 'circle') return [o.x - o.r, o.x + o.r, o.z - o.r, o.z + o.r]
  return [Math.min(o.x1, o.x2), Math.max(o.x1, o.x2), Math.min(o.z1, o.z2), Math.max(o.z1, o.z2)]
}

function cell(value: number) {
  return Math.floor(value / CELL)
}

/** How far, and in which direction, a circle must move to stop touching an obstacle. */
export function overlap(x: number, z: number, r: number, o: Obstacle): Push | null {
  let [nearestX, nearestZ] = [0, 0]
  if (o.kind === 'box') [nearestX, nearestZ] = [clamp(x, o.minX, o.maxX), clamp(z, o.minZ, o.maxZ)]
  else if (o.kind === 'circle') [nearestX, nearestZ] = [o.x, o.z]
  else {
    const [ex, ez] = [o.x2 - o.x1, o.z2 - o.z1]
    const t = clamp(((x - o.x1) * ex + (z - o.z1) * ez) / (ex * ex + ez * ez || 1), 0, 1)
    ;[nearestX, nearestZ] = [o.x1 + ex * t, o.z1 + ez * t]
  }
  const reach = o.kind === 'circle' ? r + o.r : r
  const dx = x - nearestX
  const dz = z - nearestZ
  if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) return null
  const distance = Math.hypot(dx, dz)
  if (distance >= reach) return null
  if (distance > 0.0001) return { x: dx / distance, z: dz / distance, depth: reach - distance }
  if (o.kind === 'circle') return { x: 1, z: 0, depth: reach }
  if (o.kind === 'wall') {
    // Exactly on the wall. Buildings are listed so that this side is the outside.
    const length = Math.hypot(o.x2 - o.x1, o.z2 - o.z1) || 1
    return { x: (o.z2 - o.z1) / length, z: -(o.x2 - o.x1) / length, depth: reach }
  }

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
    if (o.kind === 'circle') continue
    if (o.kind === 'wall') {
      // Where do the two lines cross, seen from above?
      const [dx, dz, ex, ez] = [to.x - from.x, to.z - from.z, o.x2 - o.x1, o.z2 - o.z1]
      const cross = dx * ez - dz * ex
      if (Math.abs(cross) < 1e-6) continue
      const t = ((o.x1 - from.x) * ez - (o.z1 - from.z) * ex) / cross
      const s = ((o.x1 - from.x) * dz - (o.z1 - from.z) * dx) / cross
      if (t < 0 || t > 1 || s < -0.01 || s > 1.01 || from.y + (to.y - from.y) * t > (o.height ?? 50) + margin) continue
      clear = Math.min(clear, Math.max(0, t - margin / (Math.hypot(dx, dz) || 1)))
      continue
    }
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
