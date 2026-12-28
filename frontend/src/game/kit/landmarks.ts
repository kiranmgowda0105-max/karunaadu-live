// Where the big models stand: stations, the stadium, the lake front and the bus station.
// Their places come from the real map. No graphics, so tests can use it.
import { roadGap, walkLine, type Point } from '../world/network.ts'
import type { Building, Patch } from '../world/patches.ts'
import { AREA_HALF, AREAS, FOOTPATH } from '../world/plan.ts'
import { CARDS, placeOn, type Unit } from './cards.ts'
import { edgeOf, onPlot, roomOf } from './fit.ts'

type Map = Pick<Patch, 'id' | 'buildings' | 'rails' | 'places' | 'water'>
/** done lists the outlines that these models replace. */
export type Landmarks = { units: Unit[]; done: Set<Building> }

const unit = (card: string, x: number, z: number, turn = 0, scale: Unit['scale'] = [1, 1, 1], look = 0): Unit => ({ card, look, x, z, turn, scale })
const NONE: Landmarks = { units: [], done: new Set() }

export function landmarksOf(map: Map): Landmarks {
  if (map.id === 'centre') return government(map)
  if (map.id === 'indiranagar') return metro(map)
  if (map.id === 'koramangala') return { units: [unit('stadium', 825, 735, 30 / 57.2958, [0.87, 0.92, 0.87])], done: new Set() }
  if (map.id === 'hsr') return { units: lakeFront(map), done: new Set() }
  if (map.id === 'majestic') return busStand(map)
  return NONE
}

/** Vidhana Soudha takes the place of its real outline, and looks at the road in front like the real one. */
function government({ buildings }: Map): Landmarks {
  const real = buildings.find(({ name }) => name === 'Vidhana Soudha')
  return real ? { units: [unit('vidhana-soudha', -18.12, -136.45, 0.80928)], done: new Set([real]) } : NONE
}

const PLATFORM = 8.6 // From the middle of the tracks to the outer edge

/** The platforms lie along the real tracks. An entrance stands on each station outline, with a bridge to the platform. */
function metro({ buildings, rails, places }: Map): Landmarks {
  const place = places.find(({ kind }) => kind === 'station')
  if (!place) return NONE
  // In the middle between the entrances, so that both bridges reach the platforms.
  const doors = buildings.filter(({ kind }) => kind === 'station').map((building) => roomOf(building).x)
  const station = { x: doors.length ? doors.reduce((sum, x) => sum + x, 0) / doors.length : place.x, z: place.z }
  const [sum, count] = [{ x: 0, z: 0, dx: 0, dz: 0 }, { n: 0 }]
  for (const { raised, points } of rails) {
    if (raised) walkLine(points, 0, 1, (x, z, dx, dz) => {
      if (Math.abs(x - station.x) > 38 || Math.abs(z - station.z) > 20) return
      const same = dx < 0 ? -1 : 1
      sum.x += x
      sum.z += z
      sum.dx += dx * same
      sum.dz += dz * same
      count.n++
    })
  }
  if (!count.n) return NONE
  const [x, z] = [sum.x / count.n, sum.z / count.n]
  const turn = Math.atan2(-sum.dz, sum.dx)
  const units = [unit('metro-station', x, z, turn)]
  const done = new Set<Building>()
  for (const building of buildings) {
    if (building.kind !== 'station') continue
    const room = roomOf(building)
    const card = CARDS['metro-entrance']
    const entrance = unit('metro-entrance', room.x, room.z, room.turn, [Math.min(1.1, room.w / card.w), 1, Math.min(1.1, room.d / card.d)])
    units.push(entrance)
    done.add(building)
    // From the lift tower straight to the edge of the platform
    const [px, pz] = placeOn(entrance, 2.3, 5.9)
    const [fx, fz] = [Math.sin(room.turn), Math.cos(room.turn)]
    const gap = Math.abs((px - x) * Math.sin(turn) + (pz - z) * Math.cos(turn)) - PLATFORM
    if (gap > 0.3 && gap < 25) units.push(unit('metro-bridge', px + (fx * gap) / 2, pz + (fz * gap) / 2, room.turn, [0.62, 1, gap / 10]))
  }
  return { units, done }
}

/** These models were made from the outlines, so they already have the right shape and place. */
function busStand({ buildings }: Map): Landmarks {
  const made = Object.keys(CARDS).filter((name) => CARDS[name].at)
  const done = new Set(buildings.filter(({ kind, outline }) => {
    if (kind === 'station') return true
    const xs = outline.map(([x]) => x)
    const zs = outline.map(([, z]) => z)
    const [w, d] = [Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)]
    return kind === 'roof' && w * d > 900 && Math.min(...xs) + w / 2 > -760 && Math.min(...zs) + d / 2 > -200
  }))
  return { units: [...made.map((name) => unit(name, ...CARDS[name].at!)), ...waitingBuses(buildings, done)], done }
}

/** Buses stand along the shelters, with their doors to the platform. */
function waitingBuses(buildings: Building[], shelters: Set<Building>): Unit[] {
  const buses: Unit[] = []
  for (const { kind, outline } of shelters) {
    if (kind !== 'roof') continue
    outline.forEach(([x1, z1], i) => {
      const [x2, z2] = outline[(i + 1) % outline.length]
      const length = Math.hypot(x2 - x1, z2 - z1)
      const [dx, dz] = [(x2 - x1) / length, (z2 - z1) / length]
      // Away from the shelter is to the right of each side.
      const [nx, nz] = [dz, -dx]
      for (let along = 8; along < length - 6; along += 15) {
        if (buses.length >= 44 || (Math.round(x1 + along) * 7) % 5 === 0) continue
        const bus = unit('parked-bus', x1 + dx * along + nx * 2.3, z1 + dz * along + nz * 2.3, Math.atan2(nz, -nx), [1, 1, 1], buses.length % 4)
        const edge = edgeOf(bus)
        if (edge.some(([x, z]) => roadGap(x, z) < FOOTPATH || buildings.some((each) => within(each.outline, x, z)))) continue
        if (buses.some((other) => Math.hypot(other.x - bus.x, other.z - bus.z) < 14 && edge.some(([x, z]) => onPlot(other, x, z)))) continue
        buses.push(bus)
      }
    })
  }
  return buses
}

/** A walkway with a railing around the water, and near the place where you arrive a gate and a pavilion. */
function lakeFront({ water, buildings }: Map): Unit[] {
  const area = AREAS.find(({ id }) => id === 'hsr')!
  const wet = (x: number, z: number) => water.some(([ring]) => within(ring, x, z))
  const units: Unit[] = []
  const shore: { x: number; z: number; nx: number; nz: number }[] = []
  for (const [ring] of water) {
    if (sizeOf(ring) < 2000) continue
    const length = ring.reduce((sum, p, i) => sum + Math.hypot(p[0] - ring[(i + 1) % ring.length][0], p[1] - ring[(i + 1) % ring.length][1]), 0)
    const pieces = Math.round(length / 6)
    const stops: Point[] = []
    walkLine([...ring, ring[0]], 0, length / pieces, (x, z) => stops.push([x, z]))
    stops.slice(0, pieces).forEach(([x1, z1], i) => {
      const [x2, z2] = stops[(i + 1) % pieces]
      const chord = Math.hypot(x2 - x1, z2 - z1)
      const [x, z] = [(x1 + x2) / 2, (z1 + z2) / 2]
      let [nx, nz] = [(z2 - z1) / chord, -(x2 - x1) / chord]
      if (wet(x + nx, z + nz)) [nx, nz] = [-nx, -nz]
      const far = Math.max(Math.abs(x - area.x), Math.abs(z - area.z))
      // Not along the edge of the map, across the road, over a narrow canal or through a building.
      if (chord < 4 || far > AREA_HALF - 14 || roadGap(x + nx * 3, z + nz * 3) < FOOTPATH || wet(x + nx * 3.4, z + nz * 3.4)) return
      if (buildings.some(({ outline }) => within(outline, x + nx * 2, z + nz * 2))) return
      shore.push({ x, z, nx, nz })
      // Two heights that differ by a few millimetres, so that pieces which meet at a corner don't flicker.
      units.push(unit('lake-walk', x + nx * 1.5, z + nz * 1.5, Math.atan2(nx, nz), [chord / 6, i % 2 ? 1 : 1.08, 1]))
    })
  }
  const { x: ax, z: az, heading } = area.arrive
  /** The place at the water that you see first, some metres ahead of where you arrive. */
  const ahead = (metres: number) => {
    const [x, z] = [ax - Math.sin(heading) * metres, az - Math.cos(heading) * metres]
    return shore.toSorted((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]
  }
  const special: Unit[] = []
  const [gate, deck] = [ahead(24), ahead(46)]
  if (gate) special.push(unit('lake-gate', gate.x + gate.nx * 7.8, gate.z + gate.nz * 7.8, Math.atan2(gate.nx, gate.nz)))
  if (deck) special.push(unit('lake-deck', deck.x + deck.nx * 4.85, deck.z + deck.nz * 4.85, Math.atan2(deck.nx, deck.nz), [0.8, 1, 0.8]))
  // The pavilion takes the place of a few pieces. Benches look at the water, and lamps stand behind.
  const walk = units.filter((piece) => !deck || Math.hypot(piece.x - deck.x, piece.z - deck.z) > 8.2)
  walk.forEach((piece, i) => {
    const back = piece.turn + Math.PI
    if (special.some((each) => Math.hypot(each.x - piece.x, each.z - piece.z) < 9)) return
    if (i % 4 === 1) special.push(unit('street-bench', ...placeOn(piece, 0, 1), back))
    if (i % 4 === 3) special.push(unit('street-lamp', ...placeOn(piece, 0, 1.75), back))
    if (i % 12 === 5) special.push(unit('street-bin', ...placeOn(piece, 0, 1.15), back))
  })
  return [...walk, ...special]
}

function within(ring: Point[], x: number, z: number) {
  let hits = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[xi, zi], [xj, zj]] = [ring[i], ring[j]]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hits = !hits
  }
  return hits
}

function sizeOf(ring: Point[]) {
  return Math.abs(ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * z, 0)) / 2
}
