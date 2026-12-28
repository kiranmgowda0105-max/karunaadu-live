import type { CityKit } from '../world/kit.ts'
import { EDGES, NODE_SIZE, NODES, nearestRoad, roadGap, walkLine, type Edge } from '../world/network.ts'
import { areaAt, AREAS, FOOTPATH, groundHeight, KERB, type AreaId } from '../world/plan.ts'
import { flowerBed } from './greens.ts'
import { areaBoard, bench, busStop, lamp } from './furniture.ts'
import { DEEP_GREEN, FLAME, GREEN, PINK, tree } from './trees.ts'
import { teaStall } from './teaStall.ts'
import { POSTERS } from '../buildings/names.ts'

const CONCRETE = 0xb9aea2
/** Where people wait for a bus, drink tea, or talk in front of their PG. turn is the way they look. */
export type Hangout = { kind: 'bus' | 'tea' | 'pg'; x: number; z: number; turn: number }

/** Most trees are green. Pink and orange ones are a surprise now and then. */
const LEAFY = [GREEN, DEEP_GREEN, GREEN, DEEP_GREEN, GREEN, DEEP_GREEN]
/** How green and how busy each area is. */
const MOOD: Record<AreaId, { trees: readonly (readonly number[])[]; wires: number; scooters: number; tea: number }> = {
  centre: { trees: [...LEAFY, DEEP_GREEN, DEEP_GREEN, FLAME], wires: 0, scooters: 0, tea: 1 },
  mgroad: { trees: [...LEAFY, PINK], wires: 0, scooters: 0.3, tea: 2 },
  indiranagar: { trees: [...LEAFY, GREEN, PINK], wires: 0.5, scooters: 0.4, tea: 3 },
  koramangala: { trees: [...LEAFY, ...LEAFY, FLAME, PINK], wires: 0.5, scooters: 0.4, tea: 3 },
  hsr: { trees: [...LEAFY, GREEN, GREEN, PINK], wires: 0.4, scooters: 0.25, tea: 2 },
  majestic: { trees: [GREEN], wires: 0.4, scooters: 0.6, tea: 3 },
}

export const edgesOf = (id: AreaId) =>
  EDGES.filter((edge) => {
    const [x, z] = edge.points[Math.floor(edge.points.length / 2)]
    const [px, pz] = edge.points[Math.floor(edge.points.length / 2) - 1]
    return areaAt((x + px) / 2, (z + pz) / 2).id === id
  })

/** Lamps, trees, wires, benches, bus stops, tea stalls, road names and parked scooters. */
export function* dressRoads(kit: CityKit, id: AreaId): Generator<void, Hangout[]> {
  const mood = MOOD[id]
  const hangouts: Hangout[] = []
  const free = (x: number, z: number, r: number) => roadGap(x, z) > 0.25 && !kit.blocked(x, z, r) && !(kit.place && kit.clearings.some((clear) => clear(x, z)))
  const { arrive } = AREAS.find((area) => area.id === id)!
  const middleOf = (edge: Edge) => edge.points[Math.floor(edge.points.length / 2)]
  const farFrom = (edge: Edge) => Math.hypot(middleOf(edge)[0] - arrive.x, middleOf(edge)[1] - arrive.z)
  // Starting where people arrive, so there is always a bus stop and a tea stall close by.
  const edges = edgesOf(id).sort((a, b) => farFrom(a) - farFrom(b))
  const named = new Map<string, number>()
  const count = (kind: Hangout['kind']) => hangouts.filter((each) => each.kind === kind).length
  const alone = (kind: Hangout['kind'], x: number, z: number, gap: number) => hangouts.every((each) => each.kind !== kind || Math.hypot(each.x - x, each.z - z) > gap)

  // The big things first, so that small ones move out of their way.
  boards(kit, id)
  for (const edge of edges) {
    walkLine(edge.points, Math.min(edge.length / 2, 18), 26, (x, z, dx, dz, along) => {
      if (along > edge.length - 14) return
      // The left side of the road. turn makes the front look at the road.
      for (const side of [1, -1]) {
        const at = (out: number, along = 0): [number, number] => [x + dz * side * (edge.half + out) + dx * along, z - dx * side * (edge.half + out) + dz * along]
        const turn = Math.atan2(-dz * side, dx * side)
        if (edge.half >= 4.5 && edge.length > 45 && count('bus') < 6 && alone('bus', x, z, 110) && [-3.5, 0, 3.5].every((a) => free(...at(1.7, a), 0.8))) {
          busStop(kit, ...at(1.75), turn)
          hangouts.push({ kind: 'bus', x: at(1.2)[0], z: at(1.2)[1], turn })
        } else if (count('tea') < mood.tea + 1 && alone('tea', x, z, 70) && [-1.5, 0, 2.6].every((a) => free(...at(1.1, a), 0.75))) {
          // The stall backs onto the road, so people drink on the footpath.
          teaStall(kit, ...at(0.85), turn + Math.PI)
          hangouts.push({ kind: 'tea', x: at(2)[0], z: at(2)[1], turn })
        }
      }
    })
  }
  hangFlags(kit, edges, free)
  yield

  for (const edge of edges) {
    const [start, end] = [NODE_SIZE[edge.a] + 8, edge.length - NODE_SIZE[edge.b] - 8]
    roadName(kit, edge, named, free)
    for (const side of [1, -1]) {
      const offset = side === 1 ? 0 : 7
      let i = kit.random() < 0.5 ? 0 : 1
      walkLine(edge.points, start + offset, 13, (x, z, dx, dz, along) => {
        if (along > end || atBend(edge, along)) return
        const [ox, oz] = [dz * side, -dx * side] // Away from the road
        const at = (out: number): [number, number] => [x + ox * (edge.half + out), z + oz * (edge.half + out)]
        i++
        const [px, pz] = at(0.75)
        if (!free(px, pz, 0.4)) return
        // Between two carriageways there is no footpath, so things stand on a raised strip.
        if (kit.place && roadGap(...at(1.7)) < 1) kit.add('plain', 'box', px, 0, pz, 1.3, KERB + 0.02, 4.4, 0xb9b3a8, Math.atan2(dx, dz))
        if (i % 2) lamp(kit, px, pz, -ox, -oz)
        else if (edge.half >= 3.5 || kit.random() < 0.6) {
          tree(kit, px, pz, edge.half >= 4.5 ? 0.95 : 0.72, kit.pick(mood.trees))
          kit.model('tree-guard', px, pz, Math.atan2(-ox, -oz), 0.84)
        } else if (!kit.model('street-planter', px, pz, Math.atan2(-ox, -oz))) flowerBed(kit, px, pz, 0.6)
      })
      if (edge.half >= 4.5 && edge.length > 50) {
        // Benches on the wide roads, and scooters parked at the kerb.
        walkLine(edge.points, start + 10 + offset, 52, (x, z, dx, dz, along) => {
          if (along > end - 6) return
          const [ox, oz] = [dz * side, -dx * side]
          const [bx, bz] = [x + ox * (edge.half + 1), z + oz * (edge.half + 1)]
          if (free(bx, bz, 0.9)) {
            bench(kit, bx, bz, Math.atan2(ox, oz))
            const [cx, cz] = [bx + dx * 1.9, bz + dz * 1.9]
            if (free(cx, cz, 0.6)) kit.model('street-bin', cx, cz, Math.atan2(ox, oz))
          }
          if (kit.random() > mood.scooters) return
          for (let n = 0; n < 4; n++) {
            const [sx, sz] = [x + ox * (edge.half - 0.95) + dx * n * 0.9, z + oz * (edge.half - 0.95) + dz * n * 0.9]
            if (kit.blocked(sx, sz, 0.5) || roadGap(sx, sz) < -1.3) continue
            kit.claim('scooter', sx, sz, 0.5)
            kit.park(kit.pick(['scooterRed', 'bikeBlack', 'scooterBlue', 'bikeRed', 'scooterCream'] as const), sx, sz, Math.atan2(ox, oz) + 0.4)
          }
        })
      }
    }
    if (edge.length > 50 && kit.random() < mood.wires) wires(kit, edge, start, end, free)
    yield
  }
  return hangouts
}

/** Rows of small flags across some streets, and a tall flagpole with a painted base at a few corners. */
function hangFlags(kit: CityKit, edges: Edge[], free: (x: number, z: number, r: number) => boolean) {
  const rows: Spot[] = []
  const posts: Spot[] = []
  const alone = (list: Spot[], x: number, z: number, gap: number) => list.every((spot) => Math.hypot(spot.x - x, spot.z - z) > gap)
  for (const edge of edges) {
    if (kit.place && posts.length < 4) walkLine(edge.points, NODE_SIZE[edge.a] + 4.5, 40, (x, z, dx, dz, along) => {
      for (const side of [1, -1]) {
        const [px, pz] = [x + dz * side * (edge.half + 1.3), z - dx * side * (edge.half + 1.3)]
        if (along > edge.length - 8 || posts.length > 3 || !alone(posts, px, pz, 75) || !free(px, pz, 1.05)) continue
        kit.model('flag-post', px, pz, Math.atan2(-dz * side, dx * side))
        kit.claim('flagpole', px, pz, 0.9)
        posts.push({ x: px, z: pz })
      }
    })
    if (edge.half < 2.6 || edge.half > 7 || edge.length < 55 || rows.length > 3) continue
    let left = 0
    walkLine(edge.points, NODE_SIZE[edge.a] + 14, 7.5, (x, z, dx, dz, along) => {
      const out = edge.half + 0.3
      const ends = [1, -1].map((side) => [x + dz * side * out, z - dx * side * out] as const)
      if (along > edge.length - 14 || (!left && (rows.length > 3 || !alone(rows, x, z, 80)))) return
      if (!ends.every(([px, pz]) => free(px, pz, 0.25))) return
      if (!left) {
        rows.push({ x, z })
        left = 4
      } else if (!--left) {
        left = 0
        return
      }
      for (const [px, pz] of ends) {
        kit.claim('bamboo', px, pz, 0.2)
        kit.wall(px, pz, 0.12, 0.12, 0, 6.5)
      }
      kit.strings.push({ x, y: 6.35, z, turn: Math.atan2(dx, dz), width: out * 2 })
    })
  }
}
type Spot = { x: number; z: number }

function boards(kit: CityKit, id: AreaId) {
  const area = AREAS.find((each) => each.id === id)!
  const { x, z, heading } = area.arrive
  // On the left footpath, a little ahead of where you arrive, turned to be read from the road.
  for (const ahead of [16, 24, 32, 40, 55]) {
    const road = nearestRoad(x - Math.sin(heading) * ahead, z - Math.cos(heading) * ahead)
    if (!road) continue
    const same = -Math.sin(heading) * road.dx - Math.cos(heading) * road.dz > 0 ? 1 : -1
    const [ox, oz] = [road.dz * same, -road.dx * same]
    const out = road.edge.half + 1.3
    const [bx, bz] = [road.x + ox * out, road.z + oz * out]
    const turn = Math.atan2(-ox, -oz)
    if ([-2.4, 0, 2.4].some((a) => kit.blocked(bx + Math.cos(turn) * a, bz - Math.sin(turn) * a, 0.4) || roadGap(bx + Math.cos(turn) * a, bz - Math.sin(turn) * a) < 0.3)) continue
    areaBoard(kit, id, bx, bz, turn)
    return
  }
}

/** The green road-name plates at corners. */
function roadName(kit: CityKit, edge: Edge, seen: Map<string, number>, free: (x: number, z: number, r: number) => boolean) {
  const { english, kannada } = edge.name
  const count = seen.get(english) ?? 0
  if (!english || edge.length < 35 || count >= 3 || kit.signs.room < 12) return
  walkLine(edge.points, NODE_SIZE[edge.a] + 8, edge.length, (x, z, dx, dz) => {
    const [px, pz] = [x + dz * (edge.half + 0.5), z - dx * (edge.half + 0.5)]
    if (!free(px, pz, 0.3)) return
    seen.set(english, count + 1)
    for (const a of [-0.95, 0.95]) kit.claim('road name', px + dx * a, pz + dz * a, 0.25)
    const text = { kannada: kannada || english, english: kannada ? english : areaAt(x, z).english, paint: '#1f5a43', ink: '#fff6df' }
    const turn = Math.atan2(-dz, dx)
    const made = kit.model('road-plate', px, pz, turn)
    if (!made) for (const a of [-0.95, 0.95]) kit.add('plain', 'pole', px + dx * a, KERB, pz + dz * a, 0.09, 2.5, 0.09, 0x565a5c)
    for (const back of [0, Math.PI]) kit.sign(text, px + Math.sin(turn + back) * 0.05, made ? 2.39 : 2.3, pz + Math.cos(turn + back) * 0.05, 2.4, made ? 0.57 : 0.6, turn + back)
  })
}

function wires(kit: CityKit, edge: Edge, start: number, end: number, free: (x: number, z: number, r: number) => boolean) {
  let last: { x: number; z: number; along: number } | null = null
  let i = 0
  walkLine(edge.points, start + 3, 24, (cx, cz, dx, dz, along) => {
    if (along > end || atBend(edge, along)) return
    const [x, z] = [cx + dz * (edge.half + 0.4), cz - dx * (edge.half + 0.4)]
    if (!free(x, z, 0.2)) {
      last = null
      return
    }
    const turn = Math.atan2(dx, dz)
    // Between two carriageways the pole stands on its own raised block.
    if (groundHeight(x, z) < KERB) kit.add('plain', 'box', x, 0, z, 0.9, KERB + 0.02, 0.9, 0xb9b3a8, turn)
    kit.add('plain', 'pole', x, KERB, z, 0.26, 8.2, 0.26, CONCRETE)
    kit.claim('pole', x, z, 0.16)
    for (const y of [7.4, 8]) kit.add('plain', 'box', x, y, z, 1.6, 0.1, 0.1, 0x6b5a50, turn)
    if (i % 3 === 1) kit.add('plain', 'cylinder', x, 5.6, z, 0.75, 1, 0.75, 0x7f8a86)
    if (kit.random() < 0.35) {
      const poster = kit.pick(POSTERS)
      for (const back of [0, Math.PI]) kit.sign(poster, x + Math.sin(turn + back) * 0.2, 2.5, z + Math.cos(turn + back) * 0.2, 1.4, 0.7, turn + back)
    }
    if (last) {
      for (const [side, y] of [[-0.7, 8.1], [0, 8.1], [0.7, 8.1]]) {
        const sag = kit.between(0.35, 0.9)
        const from = last
        const point = (t: number): [number, number, number] => [from.x + (x - from.x) * t + dz * side, y - Math.sin(t * Math.PI) * sag, from.z + (z - from.z) * t - dx * side]
        for (let s = 0; s < 4; s++) kit.stick('wire', point(s / 4), point((s + 1) / 4), 0.035, 0x2c2d30)
      }
    }
    last = { x, z, along }
    i++
  })
}

/** Long vehicles swing wide at sharp bends, so nothing stands there. */
function atBend(edge: Edge, along: number) {
  let before = 0
  for (let i = 1; i < edge.points.length - 1; i++) {
    const [[x0, z0], [x1, z1], [x2, z2]] = [edge.points[i - 1], edge.points[i], edge.points[i + 1]]
    before += Math.hypot(x1 - x0, z1 - z0)
    const turn = Math.atan2(x2 - x1, z2 - z1) - Math.atan2(x1 - x0, z1 - z0)
    if (Math.abs(before - along) < 11 && Math.cos(turn) < 0.94) return true
  }
  return false
}

/** Corners where several roads meet, used by crossings and signals. */
export const cornersOf = (id: AreaId) => NODES.map((_, i) => i).filter((i) => areaAt(...NODES[i]).id === id)
export const PATH_MIDDLE = FOOTPATH * 0.68
