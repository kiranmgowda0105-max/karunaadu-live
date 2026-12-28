// Chooses which model stands on each real building outline, and where. No graphics, so tests can use it.
import { nearestRoad, roadGap, walkLine, type Point } from '../world/network.ts'
import type { Building, Kind, Patch } from '../world/patches.ts'
import { FOOTPATH, type AreaId } from '../world/plan.ts'
import { CARDS, placeOn, type Unit } from './cards.ts'

/** Which models suit a kind of building. The number says how much it is liked: lower is better. */
type Wish = Record<string, number>
const HOUSES: Wish = { 'house-old': 0, 'house-modern': 0, 'house-garden': 0, 'house-slim': 0.1, 'house-row': 0.12 }
const SHOPS: Wish = { 'shop-small': 0.08, 'shop-row': 0.12, 'shops-2': 0, 'shops-3': 0, 'shops-4': 0, bakery: 0.05, clinic: 0.12, darshini: 0.1 }
const WISHES: Partial<Record<Kind, (levels: number, area: AreaId) => Wish>> = {
  house: (levels, area): Wish => (levels >= 3 ? { 'house-modern': 0, 'house-slim': 0.05, 'house-row': 0.1, 'flats-3': 0.05, 'house-garden': 0.25, 'pg-house': -0.2, 'pg-slim': -0.2, ...(area === 'hsr' && { 'flats-3': 0 }) } : HOUSES),
  apartment: (levels): Wish => (levels <= 3 ? { 'flats-3': 0, 'flats-5': 0.2, 'pg-house': -0.2, 'pg-slim': -0.2 } : levels <= 5 ? { 'flats-5': 0, 'flats-3': 0.15, 'flats-9': 0.35, 'pg-house': -0.2, 'pg-slim': -0.2 } : { 'flats-9': 0, 'flats-5': 0.12 }),
  office: (levels): Wish => (levels >= 5 ? { 'office-tech': 0, 'office-glass': 0.1 } : { 'office-glass': 0, 'office-tech': 0.2 }),
  shops: (_, area): Wish => (area === 'majestic' ? { ...SHOPS, market: 0, lodge: 0.12 } : area === 'indiranagar' ? { ...SHOPS, 'cafe-house': 0.12 } : SHOPS),
  cafe: (): Wish => ({ 'cafe-corner': 0, 'cafe-house': 0, darshini: 0.2, bakery: 0.2, 'shop-small': 0.3, 'shop-row': 0.3 }),
  hotel: (levels): Wish => (levels >= 6 ? { 'hotel-modern': 0, lodge: 0.1 } : { lodge: 0, 'hotel-modern': 0.08, 'pg-house': 0.05 }),
  market: (): Wish => ({ market: 0, 'shops-3': 0.12, 'shops-4': 0.12, 'shops-2': 0.12, lodge: 0.2 }),
  school: () => ({ school: 0 }),
  hindu: () => ({ temple: 0, 'temple-small': 0.3 }),
  christian: () => ({ church: 0 }),
}
/** Only one of these on each outline, and never a house in its place. */
const SACRED: Kind[] = ['hindu', 'christian']
/** When nothing suits the kind, anything ordinary that has the right size. */
const ANYTHING: Wish = { ...HOUSES, 'shop-small': 0.3, 'shop-row': 0.3, 'shops-2': 0.1, 'shops-3': 0.1, 'flats-3': 0.1, 'flats-5': 0.2, 'pg-house': -0.1, 'pg-slim': -0.1 }

const [SMALLEST, LARGEST] = [0.76, 1.24]
/** A few PGs in every area are enough, far from each other. */
const PGS = { most: 8, apart: 95 }
/** Two models of the same version are never closer than this. */
const APART = 34

type Room = { x: number; z: number; turn: number; w: number; d: number }

/** The rectangle around an outline, seen from the road that its front should face. */
export function roomOf({ outline }: Pick<Building, 'outline'>): Room {
  const walls = outline.map(([x1, z1], i) => {
    const [x2, z2] = outline[(i + 1) % outline.length]
    const width = Math.hypot(x2 - x1, z2 - z1) || 1
    const turn = Math.atan2((z2 - z1) / width, -(x2 - x1) / width)
    const [x, z] = [(x1 + x2) / 2, (z1 + z2) / 2]
    // Look from a few metres in front of the wall. A road that is further from there lies behind or beside the building.
    const gap = roadGap(x, z)
    const road = nearestRoad(x + Math.sin(turn) * Math.min(6, gap), z + Math.cos(turn) * Math.min(6, gap))
    const faces = road !== null && road.gap < gap - Math.min(6, gap) * 0.6
    // Close roads count, and the main road counts more than a side street.
    return { width, turn, score: faces ? gap - (road.edge.half > 4 && gap < 15 ? 12 : 0) : 50 + gap }
  })
  // A short wall is often only a cut corner, and no place for a front.
  const widest = Math.max(...walls.map(({ width }) => width))
  const { turn } = walls.filter(({ width }) => width > Math.min(5.5, widest * 0.6)).toSorted((a, b) => a.score - b.score)[0]
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const across = outline.map(([x, z]) => x * c - z * s)
  const out = outline.map(([x, z]) => x * s + z * c)
  const [a0, a1, o0, o1] = [Math.min(...across), Math.max(...across), Math.min(...out), Math.max(...out)]
  const [a, o] = [(a0 + a1) / 2, (o0 + o1) / 2]
  return { x: a * c + o * s, z: -a * s + o * c, turn, w: a1 - a0, d: o1 - o0 }
}

const inOutline = (outline: Point[], x: number, z: number) => {
  let hits = false
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [[xi, zi], [xj, zj]] = [outline[i], outline[j]]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hits = !hits
  }
  return hits
}

/** Points along the edge of a model's plot. */
export function edgeOf(unit: Unit, inset = 0): Point[] {
  const { w, d } = CARDS[unit.card]
  const [hw, hd] = [w / 2 - inset, d / 2 - inset]
  const points: Point[] = []
  for (const t of [-1, -0.5, 0, 0.5]) points.push(placeOn(unit, hw * t, -hd), placeOn(unit, hw, hd * t), placeOn(unit, -hw * t, hd), placeOn(unit, -hw, -hd * t))
  return points
}

/** Is this place inside a model's plot? */
export function onPlot(unit: Unit, x: number, z: number, inset = 0) {
  const { w, d } = CARDS[unit.card]
  const [dx, dz] = [x - unit.x, z - unit.z]
  const [c, s] = [Math.cos(unit.turn), Math.sin(unit.turn)]
  return Math.abs(dx * c - dz * s) < (w * unit.scale[0]) / 2 - inset && Math.abs(dx * s + dz * c) < (d * unit.scale[2]) / 2 - inset
}

export class Fitter {
  private readonly placed: Unit[] = []
  private readonly random: () => number
  private readonly area: AreaId
  private readonly others: { building: Building; x: number; z: number; r: number }[]

  /** Points below the metro line. Nothing tall may stand there. */
  private readonly line: Point[] = []

  constructor(area: AreaId, buildings: Building[], random: () => number, rails: Patch['rails'] = []) {
    for (const { raised, points } of rails) if (raised) walkLine(points, 0, 2.5, (x, z, dx, dz) => this.line.push([x + dz * 2.6, z - dx * 2.6], [x - dz * 2.6, z + dx * 2.6]))
    this.area = area
    this.random = random
    this.others = buildings.map((building) => {
      const xs = building.outline.map(([x]) => x)
      const zs = building.outline.map(([, z]) => z)
      const [x, z] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2]
      return { building, x, z, r: Math.hypot(Math.max(...xs) - x, Math.max(...zs) - z) }
    })
  }

  /** Does the metro run over this outline? On the map such a building is usually part of the line. */
  underLine({ outline }: Building) {
    return this.line.some(([x, z]) => inOutline(outline, x, z))
  }

  /** Landmarks stand first, and everything else keeps clear of them. */
  reserve(units: Unit[]) {
    this.placed.push(...units)
  }

  /** The models for one outline, or nothing when no model fits well. Then the old way of building is used. */
  fit(building: Building): Unit[] | null {
    const wish = WISHES[building.kind]?.(building.levels, this.area)
    if (!wish) return null
    const room = roomOf(building)
    // A shed that is smaller than any real house is left out, so a tree can grow there.
    if (SACRED.includes(building.kind)) {
      // A long narrow outline may have its front at the short side.
      const units = this.choose(building, room, wish) ?? this.choose(building, { ...room, turn: room.turn + Math.PI / 2, w: room.d, d: room.w }, wish)
      if (units) this.placed.push(...units)
      return units
    }
    const units = this.choose(building, room, wish) ?? this.choose(building, room, ANYTHING) ?? (room.w * room.d < 60 ? [] : null)
    if (units) this.placed.push(...units)
    return units
  }

  private choose(building: Building, room: Room, wish: Wish): Unit[] | null {
    const options: { score: number; names: string; count: number; sx: number; sz: number }[] = []
    for (const [name, dislike] of Object.entries(wish)) {
      const card = CARDS[name]
      if (!card) continue
      const pg = name.startsWith('pg-')
      if (pg && !this.wantsPg(room)) continue
      for (let count = 1; count <= (pg || SACRED.includes(building.kind) ? 1 : 8); count++) {
        const [sx, sz] = [room.w / count / card.w, room.d / card.d]
        if (sx < SMALLEST || sz < SMALLEST) continue
        // Too much room is fine: the rest is a yard. But it is better to fill it.
        const score = Math.abs(Math.log(sx)) + Math.abs(Math.log(sz)) * 0.6 + dislike + this.random() * 0.22 + this.near(room.x, room.z, name) * 0.08
        options.push({ score, names: name, count, sx: Math.min(LARGEST, sx), sz: Math.min(LARGEST - 0.04, sz) })
      }
    }
    options.sort((a, b) => a.score - b.score)
    for (const option of options.slice(0, 6)) {
      const units = this.lay(building, room, option)
      if (units) return units
    }
    return null
  }

  private wantsPg({ x, z }: Room) {
    const pgs = this.placed.filter(({ card }) => card.startsWith('pg-'))
    return pgs.length < PGS.most && pgs.every((unit) => Math.hypot(unit.x - x, unit.z - z) > PGS.apart)
  }

  private near(x: number, z: number, card: string) {
    return this.placed.filter((unit) => unit.card === card && Math.hypot(unit.x - x, unit.z - z) < APART).length
  }

  private lay(building: Building, room: Room, { names, count, sx, sz }: { names: string; count: number; sx: number; sz: number }): Unit[] | null {
    const card = CARDS[names]
    const step = room.w / count
    const [c, s] = [Math.cos(room.turn), Math.sin(room.turn)]
    // Try the full size first, then a little smaller, so that it keeps clear of roads and neighbours.
    for (const shrink of [1, 0.94, 0.88, 0.82]) {
      const [kx, kz] = [Math.max(sx * shrink, SMALLEST * 0.95), Math.max(sz * shrink, SMALLEST * 0.95)]
      const [spareX, spareZ] = [Math.max(0, step - card.w * kx) / 2, Math.max(0, room.d - card.d * kz)]
      const units: Unit[] = []
      for (let i = 0; i < count; i++) {
        const taken = new Set([...this.placed, ...units].filter((unit) => unit.card === names && Math.hypot(unit.x - room.x, unit.z - room.z) < APART).map((unit) => unit.look))
        const free = [0, 1, 2, 3].filter((look) => !taken.has(look))
        if (!free.length) break
        const look = free[Math.floor(this.random() * free.length)]
        const height = 0.96 + this.random() * 0.1
        // The middle of its place first, then a bit to the side or further back, for example at a rounded street corner.
        for (const [side, back] of [[0, 0], [-1, 0], [1, 0], [0, 0.5], [-1, 0.5], [1, 0.5], [0, 1], [-1, 1], [1, 1]]) {
          const across = (i + 0.5) * step - room.w / 2 + side * spareX
          const out = room.d / 2 - (card.d * kz) / 2 - back * spareZ
          const unit = { card: names, look, x: room.x + across * c + out * s, z: room.z - across * s + out * c, turn: room.turn, scale: [kx, height, kz] as Unit['scale'] }
          if (!this.clear(unit, building)) continue
          units.push(unit)
          break
        }
      }
      // One missing at the end of a long row is fine. That place stays open.
      if (units.length && units.length >= count * 0.6) return units
    }
    return null
  }

  /** Off the road and the footpath, and not in a neighbour. */
  private clear(unit: Unit, own: Building) {
    const { w, d } = CARDS[unit.card]
    const reach = Math.hypot(w * unit.scale[0], d * unit.scale[2]) / 2
    const edge = edgeOf(unit)
    if (edge.some(([x, z]) => roadGap(x, z) < FOOTPATH - 0.05)) return false
    if (this.line.some(([x, z]) => onPlot(unit, x, z))) return false
    const inner = edgeOf(unit, 0.35)
    for (const { building, x, z, r } of this.others) {
      if (building === own || Math.hypot(x - unit.x, z - unit.z) > r + reach) continue
      if (inner.some(([px, pz]) => inOutline(building.outline, px, pz)) || building.outline.some(([px, pz]) => onPlot(unit, px, pz, 0.35))) return false
    }
    return this.placed.every((other) => Math.hypot(other.x - unit.x, other.z - unit.z) > 40 || !inner.some(([px, pz]) => onPlot(other, px, pz)) && !edgeOf(other, 0.35).some(([px, pz]) => onPlot(unit, px, pz)))
  }
}
