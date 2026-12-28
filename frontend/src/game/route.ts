// How vehicles find their way along the real roads. No graphics, so it can be tested alone.
import { EDGES, EXITS, NODE_SIZE, nearestRoad, type Point, type Way } from './world/network.ts'

export type Spot = { x: number; z: number; heading: number }
export type Thing = { x: number; z: number; r: number }

export const endOf = ({ edge, forward }: Way) => (forward ? edge.b : edge.a)
export const startOf = ({ edge, forward }: Way) => (forward ? edge.a : edge.b)

/** How far left of the middle to drive. India drives on the left. Roads with one direction may use any lane. */
function keepLeft({ edge }: Way, lane: number) {
  return edge.oneway ? edge.half * 0.45 * lane : edge.half * 0.5
}

const lanes = new Map<string, Spot[]>()

/** The left lane of a road, with a spot every metre. It stops short of the corner at both ends. */
export function laneOf(way: Way, lane = 1): Spot[] {
  const key = `${way.edge.id} ${way.forward} ${way.edge.oneway ? lane : 1}`
  const known = lanes.get(key)
  if (known) return known
  const points = way.forward ? way.edge.points : way.edge.points.toReversed()
  const shift = keepLeft(way, lane)
  // Move every corner of the line to the left, along the middle direction of its two sides.
  const moved = points.map(([x, z], i): Point => {
    const before = points[Math.max(0, i - 1)]
    const after = points[Math.min(points.length - 1, i + 1)]
    const one = unit(i ? before : points[0], i ? points[i] : points[1])
    const two = unit(i < points.length - 1 ? points[i] : before, i < points.length - 1 ? after : points[i])
    const [dx, dz] = [one[0] + two[0], one[1] + two[1]]
    const length = Math.hypot(dx, dz) || 1
    const stretch = Math.min(1.6, 2 / length)
    return [x + (dz / length) * shift * stretch, z - (dx / length) * shift * stretch]
  })
  const spots: Spot[] = []
  let total = 0
  for (let i = 1; i < moved.length; i++) total += distance(moved[i - 1], moved[i])
  const room = total * 0.36
  const [from, to] = [Math.min(room, NODE_SIZE[startOf(way)] + 1.5), total - Math.min(room, NODE_SIZE[endOf(way)] + 1.5)]
  let before = 0
  let next = from
  for (let i = 1; i < moved.length; i++) {
    const length = distance(moved[i - 1], moved[i])
    const [dx, dz] = unit(moved[i - 1], moved[i])
    for (; next <= before + length && next <= to; next += 1) {
      const t = next - before
      spots.push({ x: moved[i - 1][0] + dx * t, z: moved[i - 1][1] + dz * t, heading: Math.atan2(-dx, -dz) })
    }
    before += length
  }
  // A real bend on the map is one sharp corner, so turn the front wheels a little before it.
  const smooth = spots.map((_, i) => {
    let [sx, sz] = [0, 0]
    for (let j = Math.max(0, i - 3); j <= Math.min(spots.length - 1, i + 3); j++) {
      sx += Math.sin(spots[j].heading)
      sz += Math.cos(spots[j].heading)
    }
    return { ...spots[i], heading: Math.atan2(sx, sz) }
  })
  lanes.set(key, smooth)
  return smooth
}

function distance(a: Point, b: Point) {
  return Math.hypot(b[0] - a[0], b[1] - a[1])
}

function unit(a: Point, b: Point): Point {
  const length = distance(a, b) || 1
  return [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
}

/** A smooth curve through a corner, from one lane to the next. */
export function turnBetween(from: Spot, to: Spot): Spot[] {
  const far = Math.hypot(to.x - from.x, to.z - from.z)
  const pull = far * 0.38
  const [ax, az] = [from.x - Math.sin(from.heading) * pull, from.z - Math.cos(from.heading) * pull]
  const [bx, bz] = [to.x + Math.sin(to.heading) * pull, to.z + Math.cos(to.heading) * pull]
  const spots: Spot[] = []
  const steps = Math.max(1, Math.round(far * 1.1))
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    const u = 1 - t
    const mix = (a: number, b: number, c: number, d: number) => a * u * u * u + 3 * b * u * u * t + 3 * c * u * t * t + d * t * t * t
    const slope = (a: number, b: number, c: number, d: number) => (b - a) * u * u + 2 * (c - b) * u * t + (d - c) * t * t
    const [dx, dz] = [slope(from.x, ax, bx, to.x), slope(from.z, az, bz, to.z)]
    spots.push({ x: mix(from.x, ax, bx, to.x), z: mix(from.z, az, bz, to.z), heading: Math.atan2(-dx, -dz) })
  }
  return spots
}

/** Roads you may take next. Never straight back, unless there is no other way. */
export function choices(way: Way): Way[] {
  const all = EXITS[endOf(way)]
  const onward = all.filter((next) => next.edge !== way.edge)
  return onward.length ? onward : all
}

/** A vehicle's own path: the lane it is in, then a curve, then the next lane, for ever. */
export class Trail {
  private spots: Spot[]
  private place = 0
  way: Way
  /** The ends of the lanes in the list, where a traffic light may stop you. */
  private stops: { place: number; way: Way }[] = []
  private readonly lane: number
  private readonly pick: (options: Way[]) => Way

  constructor(way: Way, along: number, lane = 1, pick = (options: Way[]) => options[Math.floor(Math.random() * options.length)]) {
    this.way = way
    this.lane = lane
    this.pick = pick
    this.spots = [...laneOf(way, lane)]
    if (this.spots.length) this.stops.push({ place: this.spots.length - 1, way })
    this.place = Math.min(along, Math.max(0, this.spots.length - 2))
    this.extend()
  }

  move(metres: number) {
    this.place += metres
    // Forget the road behind, so the list stays short.
    if (this.place > 40) {
      const past = Math.floor(this.place) - 5
      this.spots.splice(0, past)
      this.place -= past
      this.stops = this.stops.filter((stop) => stop.place > past).map(({ place, way }) => ({ place: place - past, way }))
    }
    this.extend()
  }

  /** The next lane end in front of the vehicle's nose, and how far the nose is from it. */
  nextStop(nose: number) {
    const stop = this.stops.find(({ place }) => place - this.place - nose > -0.6)
    return stop && { way: stop.way, distance: stop.place - this.place - nose }
  }

  /** The spot this many metres ahead. */
  at(ahead = 0): Spot {
    const place = this.place + ahead
    const i = Math.min(this.spots.length - 2, Math.floor(place))
    const [a, b] = [this.spots[i], this.spots[i + 1]]
    const t = Math.min(1, place - i)
    const turn = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading))
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: a.heading + turn * t }
  }

  private extend() {
    while (this.spots.length - this.place < 45) {
      this.way = this.pick(choices(this.way))
      const lane = laneOf(this.way, this.lane)
      if (!lane.length) continue
      const last = this.spots.at(-1)
      if (last) this.spots.push(...turnBetween(last, lane[0]))
      this.spots.push(...lane)
      this.stops.push({ place: this.spots.length - 1, way: this.way })
    }
  }
}

/** The shortest legal drive from one place to another, as a list of roads. */
export function findWay(from: { x: number; z: number }, to: { x: number; z: number }): Way[] {
  const start = nearestRoad(from.x, from.z)
  const goal = nearestRoad(to.x, to.z)
  if (!start || !goal) return []
  const cost = new Map<number, number>()
  const cameBy = new Map<number, Way>()
  const open = new Set<number>()
  const reach = (node: number, total: number, way: Way) => {
    if (total >= (cost.get(node) ?? Infinity)) return
    cost.set(node, total)
    cameBy.set(node, way)
    open.add(node)
  }
  reach(start.edge.b, start.edge.length - start.along, { edge: start.edge, forward: true })
  if (!start.edge.oneway) reach(start.edge.a, start.along, { edge: start.edge, forward: false })
  while (open.size) {
    let node = -1
    for (const each of open) if (node < 0 || cost.get(each)! < cost.get(node)!) node = each
    open.delete(node)
    for (const way of EXITS[node]) reach(endOf(way), cost.get(node)! + way.edge.length, way)
  }
  const ends: { node: number; extra: number; way: Way }[] = [{ node: goal.edge.a, extra: goal.along, way: { edge: goal.edge, forward: true } }]
  if (!goal.edge.oneway) ends.push({ node: goal.edge.b, extra: goal.edge.length - goal.along, way: { edge: goal.edge, forward: false } })
  const total = (end: (typeof ends)[0]) => (cost.get(end.node) ?? Infinity) + end.extra
  const best = ends.reduce((a, b) => (total(b) < total(a) ? b : a))
  if (total(best) === Infinity) return []
  const ways = [best.way]
  let node = best.node
  for (let i = 0; i < EDGES.length; i++) {
    const way = cameBy.get(node)!
    ways.unshift(way)
    if (way.edge === start.edge) break
    node = startOf(way)
  }
  return ways
}

/** The drive from one place to another as a line, for the map. */
export function routeLine(from: { x: number; z: number }, to: { x: number; z: number }): Point[] {
  const ways = findWay(from, to)
  if (!ways.length) return []
  const [start, goal] = [nearestRoad(from.x, from.z)!, nearestRoad(to.x, to.z)!]
  const line: Point[] = [[from.x, from.z]]
  ways.forEach(({ edge, forward }, i) => {
    const points = forward ? edge.points : edge.points.toReversed()
    let along = 0
    points.forEach((point, n) => {
      if (n) along += distance(points[n - 1], point)
      // Leave out the road behind the start and beyond the goal.
      if (i === 0 && along < (forward ? start.along : edge.length - start.along)) return
      if (i === ways.length - 1 && along > (forward ? goal.along : edge.length - goal.along)) return
      line.push(point)
    })
  })
  line.push([to.x, to.z])
  return line
}

export function lengthOf(line: Point[]) {
  let total = 0
  for (let i = 1; i < line.length; i++) total += distance(line[i - 1], line[i])
  return total
}

/**
 * How far to the right a vehicle must move to pass something that stands in its lane. 0 means the lane is free.
 * me is where it would be in the middle of its lane.
 */
export function wayAround(me: Spot, halfWidth: number, parked: Thing[], ahead: number, behind: number) {
  const [forwardX, forwardZ] = [-Math.sin(me.heading), -Math.cos(me.heading)]
  let needed = 0
  for (const { x, z, r } of parked) {
    const [dx, dz] = [x - me.x, z - me.z]
    const along = dx * forwardX + dz * forwardZ
    const right = dz * forwardX - dx * forwardZ
    if (along > ahead + r || along < -behind - r || Math.abs(right) > halfWidth + r + 0.35) continue
    needed = Math.max(needed, right + r + halfWidth + 0.55)
  }
  return needed
}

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
