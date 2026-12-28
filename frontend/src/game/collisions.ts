// The one collision system of the game. Everything solid is one of a few simple shapes with a bottom
// and a top, so people can stand on it, walk below it, or bump into it. No graphics here.

type Heights = {
  /** Where the shape starts and ends. Without numbers it goes from deep below the ground to the sky. */
  bottom?: number
  top?: number
}
/** Boxes (also turned ones), circles (trunks, poles), walls (one thin line) and prisms (the real outline of a building). */
export type Obstacle = Heights & (
  | { kind: 'box'; x: number; z: number; /** Half of the width and depth. */ w: number; d: number; /** Cosine and sine of the turn. */ c: number; s: number }
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'wall'; x1: number; z1: number; x2: number; z2: number }
  | { kind: 'prism'; points: [number, number][]; bounds: Bounds }
)
type Bounds = [minX: number, maxX: number, minZ: number, maxZ: number]
export type Push = { x: number; z: number; depth: number }

export const BELOW = -5
export const SKY = 60
export const topOf = (o: Obstacle) => o.top ?? SKY
export const bottomOf = (o: Obstacle) => o.bottom ?? BELOW

/** x, z is the middle. w and d are the full width and depth, turn is in radians. */
export function boxAt(x: number, z: number, w: number, d: number, turn = 0, bottom?: number, top?: number): Obstacle {
  return { kind: 'box', x, z, w: w / 2, d: d / 2, c: Math.cos(turn), s: Math.sin(turn), bottom, top }
}

export function prismOf(points: [number, number][], bottom?: number, top?: number): Obstacle {
  const [xs, zs] = [points.map(([x]) => x), points.map(([, z]) => z)]
  return { kind: 'prism', points, bounds: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], bottom, top }
}

const CELL = 8
/** The longest reach of a person or a bus from its middle. */
const REACH = 6
const WIDE_CELL = 24
/** The camera stands up to this far behind the player. */
const WIDE_REACH = 18
const NONE: Obstacle[] = []

/**
 * A city has thousands of shapes, and checking all of them 60 times a second is slow.
 * So the map is cut into squares, and each square remembers only what is near it.
 */
export class ObstacleGrid {
  private readonly cells = new Map<string, Obstacle[]>()
  private readonly wide = new Map<string, Obstacle[]>()
  readonly all: Obstacle[] = []

  constructor(obstacles: Obstacle[]) {
    for (const _ of this.add(obstacles)) continue
  }

  /** Adds more things, a few hundred at a time so the game stays smooth. */
  *add(obstacles: Obstacle[]): Generator<void> {
    let count = 0
    for (const o of obstacles) {
      if (++count % 200 === 0) yield
      this.all.push(o)
      file(this.cells, o, CELL, REACH)
      if (stopsView(o)) file(this.wide, o, WIDE_CELL, WIDE_REACH)
    }
  }

  /** Everything that a person or a vehicle standing here could touch. */
  near(x: number, z: number): Obstacle[] {
    return this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? NONE
  }

  /** The big things around here that the camera must not go through. */
  around(x: number, z: number): Obstacle[] {
    return this.wide.get(`${Math.floor(x / WIDE_CELL)},${Math.floor(z / WIDE_CELL)}`) ?? NONE
  }
}

function file(cells: Map<string, Obstacle[]>, o: Obstacle, size: number, reach: number) {
  const [minX, maxX, minZ, maxZ] = boundsOf(o)
  for (let cx = Math.floor((minX - reach) / size); cx <= Math.floor((maxX + reach) / size); cx++) {
    for (let cz = Math.floor((minZ - reach) / size); cz <= Math.floor((maxZ + reach) / size); cz++) {
      const key = `${cx},${cz}`
      const list = cells.get(key)
      if (list) list.push(o)
      else cells.set(key, [o])
    }
  }
}

/** Thin poles and low things may pass in front of the camera. */
function stopsView(o: Obstacle) {
  if (o.kind === 'circle') return o.r >= 0.4 && topOf(o) - Math.max(0, bottomOf(o)) > 0.4
  if (o.kind === 'box') return Math.max(o.w, o.d) > 0.3 && topOf(o) > 0.3
  return true
}

export function boundsOf(o: Obstacle): Bounds {
  if (o.kind === 'prism') return o.bounds
  if (o.kind === 'circle') return [o.x - o.r, o.x + o.r, o.z - o.r, o.z + o.r]
  if (o.kind === 'wall') return [Math.min(o.x1, o.x2), Math.max(o.x1, o.x2), Math.min(o.z1, o.z2), Math.max(o.z1, o.z2)]
  const [ex, ez] = [Math.abs(o.c) * o.w + Math.abs(o.s) * o.d, Math.abs(o.s) * o.w + Math.abs(o.c) * o.d]
  return [o.x - ex, o.x + ex, o.z - ez, o.z + ez]
}

/** How far, and in which direction, a circle must move to stop touching a shape, seen from above. */
export function overlap(x: number, z: number, r: number, o: Obstacle): Push | null {
  if (o.kind === 'circle') return apart(x - o.x, z - o.z, r + o.r)
  if (o.kind === 'box') {
    // Turn the world so that the box is straight.
    const [dx, dz] = [x - o.x, z - o.z]
    const [a, b] = [dx * o.c - dz * o.s, dx * o.s + dz * o.c]
    const [overA, overB] = [Math.abs(a) - o.w, Math.abs(b) - o.d]
    if (overA >= r || overB >= r) return null
    let push: Push | null
    if (overA > 0 || overB > 0) push = apart(overA > 0 ? Math.sign(a) * overA : 0, overB > 0 ? Math.sign(b) * overB : 0, r)
    // The middle is inside the box, so leave through the closest side.
    else push = overA > overB ? { x: Math.sign(a) || 1, z: 0, depth: r - overA } : { x: 0, z: Math.sign(b) || 1, depth: r - overB }
    return push && { x: push.x * o.c + push.z * o.s, z: -push.x * o.s + push.z * o.c, depth: push.depth }
  }
  if (o.kind === 'wall') return fromLine(x, z, r, o.x1, o.z1, o.x2, o.z2)
  const [minX, maxX, minZ, maxZ] = o.bounds
  if (x < minX - r || x > maxX + r || z < minZ - r || z > maxZ + r) return null
  // The closest side of the outline.
  let [best, bestX, bestZ, side] = [Infinity, 0, 0, 0]
  const { points } = o
  for (let i = 0; i < points.length; i++) {
    const [x1, z1] = points[i]
    const [x2, z2] = points[(i + 1) % points.length]
    const [px, pz] = closest(x, z, x1, z1, x2, z2)
    const far = (x - px) ** 2 + (z - pz) ** 2
    if (far < best) [best, bestX, bestZ, side] = [far, px, pz, i]
  }
  const far = Math.sqrt(best)
  if (!within(points, x, z)) return far < r ? apart(x - bestX, z - bestZ, r) ?? outwards(points, side, r) : null
  return far > 0.0001 ? { x: (bestX - x) / far, z: (bestZ - z) / far, depth: far + r } : outwards(points, side, r)
}

/** Buildings are listed so that the outside is on the right of each side. */
function outwards(points: [number, number][], side: number, r: number): Push {
  const [[x1, z1], [x2, z2]] = [points[side], points[(side + 1) % points.length]]
  const length = Math.hypot(x2 - x1, z2 - z1) || 1
  return { x: (z2 - z1) / length, z: -(x2 - x1) / length, depth: r }
}

function apart(dx: number, dz: number, reach: number): Push | null {
  if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) return null
  const distance = Math.hypot(dx, dz)
  if (distance >= reach) return null
  return distance > 0.0001 ? { x: dx / distance, z: dz / distance, depth: reach - distance } : { x: 1, z: 0, depth: reach }
}

function fromLine(x: number, z: number, r: number, x1: number, z1: number, x2: number, z2: number): Push | null {
  const [px, pz] = closest(x, z, x1, z1, x2, z2)
  const [dx, dz] = [x - px, z - pz]
  if (Math.abs(dx) < 0.0001 && Math.abs(dz) < 0.0001) return outwards([[x1, z1], [x2, z2]], 0, r)
  return apart(dx, dz, r)
}

function closest(x: number, z: number, x1: number, z1: number, x2: number, z2: number): [number, number] {
  const [ex, ez] = [x2 - x1, z2 - z1]
  const t = clamp(((x - x1) * ex + (z - z1) * ez) / (ex * ex + ez * ez || 1), 0, 1)
  return [x1 + ex * t, z1 + ez * t]
}

function within(points: [number, number][], x: number, z: number) {
  let hits = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [[xi, zi], [xj, zj]] = [points[i], points[j]]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hits = !hits
  }
  return hits
}

// ---- Standing, stepping and falling ----

/** What moves through the world: how high it can step up, how tall it is, and how wide its feet are. */
export type Body = { climb: number; tall: number; feet: number }
export const PERSON: Body = { climb: 0.4, tall: 1.75, feet: 0.12 }
export type Ground = (x: number, z: number) => number
const FLAT: Ground = () => 0
const GRAVITY = 14
const FASTEST_FALL = 25
/** Two numbers that should be equal are never exactly equal in a computer. */
const HAIR = 0.005

/** Is this in the way of someone whose feet are at this height? Low steps and high roofs are not. */
export function inTheWay(o: Obstacle, feet: number, { climb, tall }: Body) {
  return topOf(o) > feet + climb + HAIR && bottomOf(o) < feet + tall
}

/** The highest surface below the feet, or one small step up. */
export function floorBelow(x: number, z: number, feet: number, body: Body, solids: Obstacle[], ground: Ground = FLAT) {
  let floor = ground(x, z)
  for (const o of solids) {
    const top = topOf(o)
    if (top > floor && top <= feet + body.climb + HAIR && o.kind !== 'wall' && overlap(x, z, body.feet, o)) floor = top
  }
  return floor
}

/** How fast feet follow small steps, in metres a second. Quicker than anyone runs up stairs, slow enough to look smooth. */
const STEPPING = 4.5

/** Moves the feet: smoothly up and down small steps, and off a high edge by falling. */
export function settle(me: { x: number; y: number; z: number; fall: number }, body: Body, solids: Obstacle[], ground: Ground = FLAT, dt: number) {
  const floor = floorBelow(me.x, me.z, me.y, body, solids, ground)
  if (me.fall === 0 && me.y - floor <= body.climb + HAIR) me.y += clamp(floor - me.y, -STEPPING * dt, STEPPING * dt)
  else {
    me.fall = Math.min(FASTEST_FALL, me.fall + GRAVITY * dt)
    me.y -= me.fall * dt
    if (me.y <= floor) [me.y, me.fall] = [floor, 0]
  }
}

/** For people that others move, such as other players: the surface they stand on, also when they appear on a platform. */
export function standingHeight(x: number, z: number, from: number, solids: Obstacle[], ground: Ground) {
  let height = floorBelow(x, z, from, PERSON, solids, ground)
  // Inside something? Then they are on top of it, for example on steps.
  for (let round = 0; round < 8; round++) {
    const over = solids.find((o) => o.kind !== 'wall' && topOf(o) > height + HAIR && topOf(o) < 4 && bottomOf(o) < height + 1 && overlap(x, z, 0.01, o))
    if (!over) break
    height = topOf(over)
  }
  return height
}

// ---- The camera ----

type Point = { x: number; y: number; z: number }

/**
 * Looks from one point to another. Returns how much of the way is clear (1 = all of it).
 * The camera uses this so it never ends up inside a building.
 */
export function clearShare(from: Point, to: Point, obstacles: Obstacle[], margin: number) {
  let clear = 1
  const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z]
  const flat = Math.hypot(dx, dz) || 1
  const [low, high] = [Math.min(from.y, to.y), Math.max(from.y, to.y)]
  for (const o of obstacles) {
    const [bottom, top] = [bottomOf(o) - margin, topOf(o) + margin]
    if (bottom > high || top < low) continue
    const between = (t: number) => from.y + dy * t > bottom && from.y + dy * t < top
    if (o.kind === 'box') {
      const [ox, oz] = [from.x - o.x, from.z - o.z]
      let [enter, leave] = [0, 1]
      const sides: [number, number, number, number][] = [
        [ox * o.c - oz * o.s, dx * o.c - dz * o.s, -o.w - margin, o.w + margin],
        [from.y, dy, bottom, top],
        [ox * o.s + oz * o.c, dx * o.s + dz * o.c, -o.d - margin, o.d + margin],
      ]
      for (const [a, change, min, max] of sides) {
        if (Math.abs(change) < 1e-9) {
          if (a < min || a > max) leave = -1
          continue
        }
        const [t1, t2] = [(min - a) / change, (max - a) / change]
        enter = Math.max(enter, Math.min(t1, t2))
        leave = Math.min(leave, Math.max(t1, t2))
      }
      if (enter <= leave) clear = Math.min(clear, enter)
    } else if (o.kind === 'circle') {
      const [ox, oz, r] = [from.x - o.x, from.z - o.z, o.r + margin]
      const [a, b, c] = [dx * dx + dz * dz, ox * dx + oz * dz, ox * ox + oz * oz - r * r]
      const inside = b * b - a * c
      if (a < 1e-9 || inside < 0 || c < 0) continue
      const t = (-b - Math.sqrt(inside)) / a
      if (t >= 0 && t <= 1 && between(t)) clear = Math.min(clear, t)
    } else {
      const lines: [number, number, number, number][] = o.kind === 'wall' ? [[o.x1, o.z1, o.x2, o.z2]] : o.points.map(([x, z], i) => [x, z, ...o.points[(i + 1) % o.points.length]])
      for (const [x1, z1, x2, z2] of lines) {
        // Where do the two lines cross, seen from above?
        const [ex, ez] = [x2 - x1, z2 - z1]
        const cross = dx * ez - dz * ex
        if (Math.abs(cross) < 1e-6) continue
        const t = ((x1 - from.x) * ez - (z1 - from.z) * ex) / cross
        const s = ((x1 - from.x) * dz - (z1 - from.z) * dx) / cross
        if (t >= 0 && t <= 1 && s > -0.01 && s < 1.01 && between(t)) clear = Math.min(clear, Math.max(0, t - margin / flat))
      }
      // From above through a flat roof, or from below through a floor.
      if (o.kind === 'prism' && Math.abs(dy) > 1e-6) for (const y of [top, bottom]) {
        const t = (y - from.y) / dy
        if (t > 0 && t < clear && within(o.points, from.x + dx * t, from.z + dz * t)) clear = t
      }
    }
  }
  return clear
}

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
