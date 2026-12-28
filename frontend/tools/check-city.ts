// Checks how everything in the city is placed, without opening the game: node tools/check-city.ts [area] [--all]
// It fills every area the same way as the game (world/area.ts) and lists what looks wrong. An empty list ends with exit code 0.
import * as THREE from 'three'
import { bottomOf, overlap, topOf, type Obstacle } from '../src/game/collisions.ts'
import { edgeOf, onPlot } from '../src/game/kit/fit.ts'
import { CARDS, type Unit } from '../src/game/kit/cards.ts'
import { fillArea } from '../src/game/world/area.ts'
import { CityKit, type Shared } from '../src/game/world/kit.ts'
import { roadGap, walkLine, type Point } from '../src/game/world/network.ts'
import { DECK } from '../src/game/street/rails.ts'
import { inside, PATCHES } from '../src/game/world/patches.ts'
import { groundHeight, KERB } from '../src/game/world/plan.ts'

type Problem = { what: string; x: number; z: number; text: string }
/** Anything drawn: a box that can lean in any direction. */
type Item = { name: string; middle: THREE.Vector3; axes: THREE.Vector3[]; half: number[]; low: number; high: number; reach: number }
type Piece = { matrix: THREE.Matrix4 }

const TOUCH = 0.07
/** Models that reach over a road on purpose. */
const ABOVE = ['metro-station', 'metro-bridge']
const only = process.argv.slice(2).find((word) => !word.startsWith('--'))
const showAll = process.argv.includes('--all')

/** Signs are not painted here. A place on the sheet is enough. */
const signs = { room: 100, place: () => SPOT, slot: () => SPOT, image: () => SPOT }
const SPOT = { left: 0, right: 1, top: 1, bottom: 0 }
const pretendDrawing = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 1, data: [] }), set: () => true })
Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => pretendDrawing, style: {} }) } })

function itemOf(name: string, matrix: THREE.Matrix4): Item {
  const axes = [0, 1, 2].map((i) => new THREE.Vector3().setFromMatrixColumn(matrix, i))
  const half = axes.map((axis) => axis.length() / 2)
  const middle = new THREE.Vector3(0, 0.5, 0).applyMatrix4(matrix)
  axes.forEach((axis) => axis.normalize())
  const up = axes.reduce((sum, axis, i) => sum + Math.abs(axis.y) * half[i], 0)
  return { name, middle, axes, half, low: middle.y - up, high: middle.y + up, reach: Math.hypot(...half) }
}

/** Do two leaning boxes touch? Looks along the sides of both. */
function touching(a: Item, b: Item) {
  if (a.low > b.high + TOUCH || b.low > a.high + TOUCH) return false
  const between = b.middle.clone().sub(a.middle)
  if (between.length() > a.reach + b.reach + TOUCH) return false
  const size = (item: Item, along: THREE.Vector3) => item.axes.reduce((sum, axis, i) => sum + Math.abs(axis.dot(along)) * item.half[i], 0)
  return [...a.axes, ...b.axes].every((along) => Math.abs(between.dot(along)) <= size(a, along) + size(b, along) + TOUCH)
}

class Near<T> {
  private readonly cells = new Map<string, T[]>()
  add(thing: T, x: number, z: number, r: number) {
    for (let cx = Math.floor((x - r) / 6); cx <= Math.floor((x + r) / 6); cx++) for (let cz = Math.floor((z - r) / 6); cz <= Math.floor((z + r) / 6); cz++) {
      const key = `${cx},${cz}`
      if (!this.cells.has(key)) this.cells.set(key, [])
      this.cells.get(key)!.push(thing)
    }
  }
  at(x: number, z: number, r = 0) {
    const found = new Set<T>()
    for (let cx = Math.floor((x - r) / 6); cx <= Math.floor((x + r) / 6); cx++) for (let cz = Math.floor((z - r) / 6); cz <= Math.floor((z + r) / 6); cz++) for (const each of this.cells.get(`${cx},${cz}`) ?? []) found.add(each)
    return [...found]
  }
}

const middleOf = (points: Point[]): Point => [points.reduce((s, p) => s + p[0], 0) / points.length, points.reduce((s, p) => s + p[1], 0) / points.length]
const sizeOf = ({ half, low }: Item) => `${half.map((h) => (h * 2).toFixed(2)).join(' x ')}, starts at ${low.toFixed(2)}`
const round = (n: number) => Math.round(n * 10) / 10

function check(patch: (typeof PATCHES)[number]) {
  const problems: Problem[] = []
  const say = (what: string, x: number, z: number, text: string) => problems.push({ what, x: round(x), z: round(z), text })
  const kit = new CityKit({ high: true, paints: {}, signs } as unknown as Shared, 11)
  const units: Unit[] = []
  const { hangouts } = drain(fillArea(kit, patch, (unit) => units.push(unit)))
  const chunks = [...(kit as unknown as { chunks: Map<string, { pieces: Map<string, Piece[]>; signs: { position: number[] } }> }).chunks.values()]

  const solids = new Near<Obstacle>()
  for (const o of kit.obstacles) {
    const [x, z, r] = o.kind === 'prism' ? [(o.bounds[0] + o.bounds[1]) / 2, (o.bounds[2] + o.bounds[3]) / 2, Math.max(o.bounds[1] - o.bounds[0], o.bounds[3] - o.bounds[2]) / 2]
      : o.kind === 'wall' ? [(o.x1 + o.x2) / 2, (o.z1 + o.z2) / 2, Math.hypot(o.x2 - o.x1, o.z2 - o.z1) / 2] : [o.x, o.z, o.kind === 'box' ? Math.hypot(o.w, o.d) : o.r]
    solids.add(o, x, z, r + 1)
  }

  // 1. Floating and buried. A part is held when a chain of touching parts leads to the ground, a building or a model.
  const items: Item[] = []
  for (const { pieces, signs: { position } } of chunks) {
    for (const [key, list] of pieces) {
      const [material, shape] = key.split(' ')
      if (material === 'wire') continue
      for (const { matrix } of list) items.push(itemOf(`${material} ${shape}`, matrix))
    }
    for (let i = 0; i < position.length; i += 18) {
      const [a, b, c] = [0, 3, 6].map((k) => new THREE.Vector3(position[i + k], position[i + k + 1], position[i + k + 2]))
      const [side, up] = [b.clone().sub(a), c.clone().sub(b)]
      const matrix = new THREE.Matrix4().makeBasis(side, up, side.clone().cross(up).normalize().multiplyScalar(0.12)).setPosition(a.clone().add(b).multiplyScalar(0.5))
      items.push(itemOf('sign', matrix))
    }
  }
  const models = units.map((unit) => {
    const { w, d, h } = CARDS[unit.card]
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(unit.x, KERB - 0.02, unit.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), unit.turn), new THREE.Vector3(w * unit.scale[0] + 0.3, (h ?? 6) * unit.scale[1], d * unit.scale[2] + 0.3))
    return { unit, item: itemOf(unit.card, matrix) }
  })
  const nearItems = new Near<Item>()
  const nearModels = new Near<(typeof models)[number]>()
  for (const item of items) nearItems.add(item, item.middle.x, item.middle.z, item.reach)
  for (const model of models) nearModels.add(model, model.unit.x, model.unit.z, model.item.reach)
  const held = new Set<Item>()
  const work: Item[] = []
  for (const item of items) {
    const { x, z } = item.middle
    const wide = Math.max(item.half[0], item.half[2])
    const ground = groundHeight(x, z)
    if (item.high < Math.min(ground, KERB - 0.02) - 0.005) say('buried', x, z, `${item.name} ${sizeOf(item)}`)
    if (item.low < ground + 0.09 || nearModels.at(x, z, item.reach).some(({ item: model }) => touching(model, item))
      || solids.at(x, z, wide).some((o) => o.kind === 'prism' && item.low < topOf(o) + 1 && overlap(x, z, wide + 0.15, o))) {
      held.add(item)
      work.push(item)
    }
  }
  while (work.length) {
    const item = work.pop()!
    for (const other of nearItems.at(item.middle.x, item.middle.z, item.reach)) if (!held.has(other) && touching(item, other)) {
      held.add(other)
      work.push(other)
    }
  }
  for (const item of items) if (!held.has(item)) say('floating', item.middle.x, item.middle.z, `${item.name} ${sizeOf(item)}`)

  // 2. Pillars that carry nothing. A lamp post or a trunk is thinner, and a gate post or a pedestal is lower.
  for (const item of items) {
    const [w, h, d] = item.half.map((half) => half * 2)
    if (!/ (cylinder|pole|box)$/.test(item.name) || h < 3 || Math.max(w, d) > 2.6 || Math.min(w, d) < 0.45 || Math.max(w, d) / Math.min(w, d) > 1.6 || item.name.startsWith('bark')) continue
    const { x, z } = item.middle
    const top: Item = { ...item, middle: new THREE.Vector3(x, item.high, z), half: [w / 2, 0.02, d / 2], low: item.high, high: item.high + 0.05 }
    if (!nearItems.at(x, z, 1).some((other) => other !== item && other.high > item.high - 0.05 && other.reach > 0.8 && touching(top, other)) && !nearModels.at(x, z, 1).some(({ item: model }) => touching(top, model))) say('pillar with nothing on it', x, z, item.name)
  }

  // 3. Buildings on each other or on a road
  // Sheds that are too small for a model are left out, so ask which outlines really became a building.
  const raised = new Set(kit.obstacles.flatMap((o) => (o.kind === 'prism' ? [o.points] : [])))
  const made = patch.buildings.filter(({ outline }) => raised.has(outline))
  const houses = [
    ...units.filter(({ card }) => CARDS[card].set !== 'street' && !ABOVE.includes(card) && card !== 'parked-bus' && !CARDS[card].at && !card.startsWith('lake-')).map((unit) => ({ name: unit.card, high: CARDS[unit.card].h * unit.scale[1], at: [unit.x, unit.z] as Point, edge: edgeOf(unit, 0.4), holds: (x: number, z: number) => onPlot(unit, x, z, 0.4) })),
    ...made.map(({ outline, name, kind, levels }) => ({ name: name || kind, high: levels * 3.3, at: middleOf(outline), edge: walk(outline), holds: (x: number, z: number) => inside([outline], x, z) })),
  ]
  const nearHouses = new Near<(typeof houses)[number]>()
  houses.forEach((house) => nearHouses.add(house, ...house.at, Math.max(...house.edge.map(([x, z]) => Math.hypot(x - house.at[0], z - house.at[1])))))
  for (const house of houses) {
    const road = house.edge.find(([x, z]) => roadGap(x, z) < 0)
    if (road) say('building on a road', ...road, house.name)
    for (const [x, z] of house.edge) {
      const other = nearHouses.at(x, z).find((each) => each !== house && each.holds(x, z) && !(made.length && each.name === house.name && house.name === 'roof'))
      if (other) {
        // Two outlines on the map that share a wall touch, and that is fine. Half a metre inside is not.
        const [mx, mz] = house.at
        const far = Math.hypot(mx - x, mz - z) || 1
        if (other.holds(x + ((mx - x) / far) * 0.5, z + ((mz - z) / far) * 0.5)) {
          say('buildings on each other', x, z, `${house.name} and ${other.name}`)
          break
        }
      }
    }
  }

  // The metro runs above the street, not through houses.
  for (const { raised, points } of patch.rails) if (raised) walkLine(points, 1, 3, (x, z, dx, dz) => {
    for (const side of [-2.1, 0, 2.1]) {
      const [px, pz] = [x + dz * side, z - dx * side]
      const house = nearHouses.at(px, pz).find((each) => each.high > DECK - 1 && each.holds(px, pz))
      if (house && !problems.some(({ what, text }) => what === 'metro through a building' && text === `${house.name} at ${house.at.map(round)}`)) say('metro through a building', px, pz, `${house.name} at ${house.at.map(round)}`)
    }
  })

  // 4. Trees, poles, statues and people in the wrong place
  const nearThings = new Near<(typeof kit.things)[number]>()
  for (const thing of kit.things) nearThings.add(thing, thing.x, thing.z, thing.crown)
  const water = (x: number, z: number) => patch.water.some((region) => inside(region, x, z))
  for (const thing of kit.things) {
    const { kind, x, z, r, crown } = thing
    const plant = kind === 'tree' || kind === 'palm'
    if (kind !== 'scooter' && roadGap(x, z) < Math.min(r, 0.45) - 0.25) say(`${kind} on a road`, x, z, `${round(roadGap(x, z))} m from the edge`)
    if (water(x, z) && kind !== 'metro pillar') say(`${kind} in water`, x, z, '')
    const house = nearHouses.at(x, z, plant ? crown : r).find((each) => each.holds(x, z) || (plant && each.edge.some(([ex, ez]) => Math.hypot(ex - x, ez - z) < crown * 0.75)))
    if (house && kind !== 'metro pillar') say(`${kind} in a building`, x, z, house.name)
    // Anything solid, other than itself, where its middle stands
    const inIt = solids.at(x, z).filter((o) => o.kind !== 'wall' && bottomOf(o) < 1.5 && topOf(o) > KERB + 0.25 && overlap(x, z, 0.02, o))
    if (kind !== 'flowers' && !solids.at(x, z, r).some((o) => bottomOf(o) < 1 && topOf(o) > 0.4 && overlap(x, z, r, o))) say(`${kind} without a collision shape`, x, z, '')
    if (plant || kind === 'lamp' || kind === 'pole') {
      const own = plant ? 0.5 : 0.35
      const other = inIt.find((o) => o.kind === 'prism' || (o.kind === 'box' && Math.min(o.w, o.d) > own + 0.05) || (o.kind === 'circle' && Math.hypot(o.x - x, o.z - z) > 0.05))
      if (other) say(`${kind} inside something`, x, z, other.kind)
    }
    if (plant) for (const other of nearThings.at(x, z, r + 0.5)) if (other !== thing && Math.hypot(other.x - x, other.z - z) < r + other.r) say(`${kind} inside something`, x, z, other.kind)
  }
  for (const { kind, x, z } of hangouts) {
    if (roadGap(x, z) < 0) say('people on a road', x, z, kind)
    // The friends of a PG stand on its own plot, in front of the door.
    if (kind === 'pg' ? kit.blocked(x, z, 0.4) : nearHouses.at(x, z).some((each) => each.holds(x, z))) say('people in a building', x, z, kind)
  }

  // 5. Drawn at body height, big enough to bump into, but not solid
  for (const item of items) {
    if (/^(leaves|glow|wire|grass|sign|flowers)/.test(item.name)) continue
    const { x, z } = item.middle
    const [w, h, d] = item.half.map((half) => half * 2)
    if (item.low > 1.4 || item.high < KERB + 0.4 || h < 0.5 || Math.max(w, d) < 0.36 || Math.min(w, d) < 0.05) continue
    // What hangs flat on a wall needs no shape of its own.
    const reach = Math.min(w, d) < 0.2 ? 0.35 : 0.1
    if (!solids.at(x, z, reach).some((o) => topOf(o) > item.low && bottomOf(o) < item.high && overlap(x, z, reach, o))) say('no collision shape', x, z, `${item.name} ${sizeOf(item)}`)
  }
  return { problems, count: items.length + units.length }
}

function drain<T>(work: Generator<void, T>) {
  for (;;) {
    const step = work.next()
    if (step.done) return step.value
  }
}

/** Points along an outline, at most 2 metres apart, 30 cm inside it. */
function walk(outline: Point[]): Point[] {
  const points: Point[] = []
  outline.forEach(([x1, z1], i) => {
    const [x2, z2] = outline[(i + 1) % outline.length]
    const length = Math.hypot(x2 - x1, z2 - z1) || 1
    const [nx, nz] = [((z2 - z1) / length) * 0.3, (-(x2 - x1) / length) * 0.3]
    const side = inside([outline], (x1 + x2) / 2 + nx, (z1 + z2) / 2 + nz) ? 1 : -1
    for (let along = Math.min(1, length / 2); along < length; along += 2) points.push([x1 + ((x2 - x1) * along) / length + nx * side, z1 + ((z2 - z1) * along) / length + nz * side])
  })
  return points
}

let total = 0
for (const patch of PATCHES) {
  if (only && patch.id !== only) continue
  const { problems, count } = check(patch)
  total += problems.length
  console.log(`${patch.id}: ${count} objects, ${problems.length} problems`)
  const kinds = Map.groupBy(problems, ({ what }) => what)
  for (const [what, list] of kinds) {
    console.log(`  ${what}: ${list.length}`)
    for (const { x, z, text } of showAll ? list : list.slice(0, 4)) console.log(`    ${x}, ${z}  ${text}`)
  }
}
console.log(total ? `${total} problems` : 'Everything stands where it should.')
process.exitCode = total ? 1 : 0
