import { middleOf } from '../buildings/raise.ts'
import { CARDS } from '../kit/cards.ts'
import { landmarksOf } from '../kit/landmarks.ts'
import type { CityKit } from '../world/kit.ts'
import { roadGap, type Point } from '../world/network.ts'
import { inside, type Patch, type Region } from '../world/patches.ts'
import { GRASSY, KERB } from '../world/plan.ts'
import { bench } from './furniture.ts'
import { DEEP_GREEN, FLAME, GREEN, palm, PINK, tree } from './trees.ts'

const PETALS = [0xd9704a, 0xe79ab2, 0xeec565, 0xf6efdf, 0xe9a94f]

/** A round bed of flowers with a brick edge. */
export function flowerBed(kit: CityKit, x: number, z: number, r: number) {
  const petal = kit.pick(PETALS)
  kit.claim('flowers', x, z, r)
  kit.add('plain', 'cylinder', x, KERB, z, r * 2, 0.22, r * 2, 0xc9bda8)
  kit.add('grass', 'cylinder', x, KERB, z, r * 1.8, 0.26, r * 1.8, 0xe8d8a8)
  const count = Math.max(3, Math.round(r * 6))
  for (let i = 0; i < count; i++) {
    const [a, far] = [i * 2.4, r * 0.8 * Math.sqrt((i + 0.5) / count)]
    kit.add('leaves', 'ball', x + Math.cos(a) * far, KERB + 0.12, z + Math.sin(a) * far, 0.5, 0.45, 0.5, i % 3 ? petal : 0x5f8f4a)
  }
}

/** A straight walk through a park: where it starts, which way it goes and how long it is. */
type Walk = { x: number; z: number; dx: number; dz: number; length: number }
const HALF = 1.3
const ACCENT = [PINK, FLAME]

/** Vidhana Soudha, if this is the lawn in front of its steps. */
function seatIn(patch: Patch, region: Region) {
  const seat = patch.id === 'centre' && landmarksOf(patch).units[0]
  return seat && inside(region, seat.x + Math.sin(seat.turn) * 84, seat.z + Math.cos(seat.turn) * 84) ? seat : null
}

/**
 * Walks through a lawn, in two directions, like a real public garden.
 * They stop at buildings, roads, statues and water, and short pieces are left out.
 */
function addWalks(kit: CityKit, patch: Patch, region: Region, lawns: Region[], walks: Walk[]) {
  const [outline] = region
  const area = areaOf(outline)
  let [x, z] = middleOf(outline)
  // Along the longest side of the park. In front of Vidhana Soudha one walk leads to the steps.
  const sides = outline.map(([ax, az], i) => [outline[(i + 1) % outline.length][0] - ax, outline[(i + 1) % outline.length][1] - az])
  let [dx, dz] = sides.reduce((best, side) => (Math.hypot(...side) > Math.hypot(...best) ? side : best))
  const seat = seatIn(patch, region)
  if (seat) [x, z, dx, dz] = [seat.x, seat.z, Math.sin(seat.turn), Math.cos(seat.turn)]
  const size = Math.hypot(dx, dz) || 1
  ;[dx, dz] = [dx / size, dz / size]
  const far = Math.max(...outline.map(([ax, az]) => Math.hypot(ax - x, az - z)))
  const GAP = 46
  for (const main of [true, false]) {
    const [ux, uz] = main ? [dx, dz] : [-dz, dx]
    const most = area < 3500 ? 0 : Math.floor(far / GAP)
    for (let k = -most; k <= most; k++) {
      const [ox, oz] = [x - uz * k * GAP, z + ux * k * GAP]
      const free = (t: number, within = [region]) => {
        const [px, pz] = [ox + ux * t, oz + uz * t]
        return [-1, 0, 1].every((s) => within.some((lawn) => inside(lawn, px - uz * s * (HALF + 0.3), pz + ux * s * (HALF + 0.3)))) &&
          roadGap(px, pz) > HALF + 0.5 && !kit.blocked(px, pz, HALF + 0.2) && !kit.covered(px, pz, HALF) && !onWalk(walks, px, pz, 0.15) && !beside(walks, px, pz, ux, uz)
      }
      let start: number | null = null
      for (let t = -far; t <= far + 1; t += 0.5) {
        if (t <= far && free(t)) start ??= t
        else if (start !== null) {
          let end = t - 0.5
          // It may go on over the next lawn, to reach the walk or the steps there.
          for (let more = 0; more < 200 && free(end + 0.5, lawns); more++) end += 0.5
          for (let more = 0; more < 200 && free(start - 0.5, lawns); more++) start -= 0.5
          // The walk in the middle leads right up to the first step.
          const foot = seat && main && k === 0 && start > 0 && start < 95 ? CARDS[seat.card].d / 2 - 0.3 : null
          if (foot) start = foot
          if (end - start >= 12) walks.push({ x: ox + ux * start, z: oz + uz * start, dx: ux, dz: uz, length: end - start })
          start = null
        }
      }
    }
  }
}

/** Is there already a walk close by that goes about the same way? */
const beside = (walks: Walk[], x: number, z: number, dx: number, dz: number) => onWalk(walks.filter((w) => Math.abs(w.dx * dx + w.dz * dz) > 0.6), x, z, 11)

/** Is this place on a walk, or closer to it than r? */
const onWalk = (walks: Walk[], x: number, z: number, r: number) =>
  walks.some((w) => {
    const along = (x - w.x) * w.dx + (z - w.z) * w.dz
    return along > -r && along < w.length + r && Math.abs((x - w.x) * w.dz - (z - w.z) * w.dx) < HALF + r
  })

/** Paving with stone edges, and trees, hedges, lamps and benches at equal distances on both sides. */
function* layWalk(kit: CityKit, walks: Walk[], walk: Walk, open: (x: number, z: number, r: number) => boolean): Generator<void> {
  const { x, z, dx, dz, length } = walk
  const turn = Math.atan2(dx, dz)
  const pieces = Math.ceil(length / 14)
  const at = (along: number, side: number): Point => [x + dx * along - dz * side, z + dz * along + dx * side]
  for (let i = 0; i < pieces; i++) {
    const [px, pz] = at(((i + 0.5) / pieces) * length, 0)
    kit.add('paving', 'box', px, KERB - 0.04, pz, HALF * 2, 0.1, length / pieces, 0xf2e6d6, turn)
    for (const side of [-1, 1]) {
      const [ex, ez] = at(((i + 0.5) / pieces) * length, side * (HALF + 0.07))
      kit.add('plain', 'box', ex, KERB - 0.04, ez, 0.16, 0.14, length / pieces, 0xcfc6b6, turn)
    }
  }
  const STEP = 9.5
  const count = Math.floor((length - 3) / STEP)
  const first = (length - count * STEP) / 2
  const accent = kit.random() < 0.3 ? kit.pick(ACCENT) : null
  const palms = !accent && kit.random() < 0.25
  for (const side of [-1, 1]) for (let i = 0; i <= count; i++) {
    const along = first + i * STEP
    const free = (px: number, pz: number, r: number) => open(px, pz, r) && !onWalk(walks, px, pz, r)
    const [tx, tz] = at(along, side * (HALF + 2.1))
    if (free(tx, tz, 0.9)) {
      if (palms) palm(kit, tx, tz, kit.between(6.6, 8))
      else tree(kit, tx, tz, 1.2, accent && i % 3 === 1 ? accent : i % 2 ? GREEN : DEEP_GREEN)
    }
    if (i === count) continue
    // Between two trees: a bench or a lamp, or a low hedge.
    const face = Math.atan2(dz * side, -dx * side)
    const kind = (i * 2 + (side > 0 ? 1 : 0) + 1) % 4
    const [mx, mz] = at(along + STEP / 2, side * (HALF + 0.85))
    if (kind === 0 && free(mx, mz, 0.5)) bench(kit, mx, mz, face)
    else if (kind === 1 && free(mx, mz, 0.3)) {
      kit.claim('lamp', mx, mz, 0.3)
      kit.model('street-lamp', mx, mz, face, 0.62)
    } else if (kind > 1) for (let h = -2; h <= 2; h++) {
      const [hx, hz] = at(along + STEP / 2 + h * 1.25, side * (HALF + 0.95))
      if (free(hx, hz, 0.45)) kit.add('leaves', 'ball', hx, KERB - 0.12, hz, 0.95, 0.95, 1.75, h % 2 ? 0x55743f : 0x5f7f46, turn)
    }
  }
  yield
}

/** Walks, trees, flower beds and benches inside every park on the map. */
export function* plantGreens(kit: CityKit, patch: Patch): Generator<void> {
  // Parks are full of trees. Yards and open plots get a few, so nothing looks bare.
  const lawns = GRASSY.has(patch.id) ? [...patch.green, ...patch.land] : patch.green
  const clear = (x: number, z: number) => kit.clearings.some((each) => each(x, z))
  const walks: Walk[] = []
  // The walk to the steps of Vidhana Soudha comes first, then the largest lawns.
  const size = (region: Region) => (seatIn(patch, region) ? Infinity : areaOf(region[0]))
  for (const region of [...lawns].sort((a, b) => (size(b) > size(a) ? 1 : -1))) if (areaOf(region[0]) > 700) addWalks(kit, patch, region, lawns, walks)
  yield
  const open = (x: number, z: number, r: number) => lawns.some((lawn) => inside(lawn, x, z)) && roadGap(x, z) > r + 0.6 && !kit.blocked(x, z, r + 0.4) && !kit.covered(x, z, Math.max(r, 3.6)) && !clear(x, z)
  for (const walk of walks) yield* layWalk(kit, walks, walk, open)

  for (const region of [...patch.green, ...patch.land]) {
    const yard = !patch.green.includes(region)
    const area = areaOf(region[0])
    const xs = region[0].map(([x]) => x)
    const zs = region[0].map(([, z]) => z)
    const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
    // Tries land outside too when the park is not a rectangle, so count only the ones inside.
    const wanted = Math.min(260, area / (lawns.includes(region) && area > 700 ? 420 : yard ? (patch.id === 'majestic' ? 340 : 480) : patch.id === 'mgroad' ? 420 : 170))
    let planted = 0
    for (let tries = 0; tries < wanted * 5 && planted < wanted; tries++) {
      const [x, z] = [kit.between(minX, maxX), kit.between(minZ, maxZ)]
      if (!inside(region, x, z) || roadGap(x, z) < (yard ? 4 : 1.5) || kit.blocked(x, z, 2.6) || kit.covered(x, z, 3.6) || onWalk(walks, x, z, 2.6) || clear(x, z)) continue
      planted++
      const dice = kit.random()
      if (dice < 0.2) flowerBed(kit, x, z, kit.between(1, 1.9))
      else if (dice < 0.28) palm(kit, x, z, kit.between(6, 8.5))
      else tree(kit, x, z, kit.between(1, 1.35), dice > 0.94 ? kit.pick(ACCENT) : kit.pick([DEEP_GREEN, GREEN]))
      if (planted % 25 === 0) yield
    }
  }
}

/** A low stone wall around lakes, canals and fountains, so nobody drives into the water. */
export function edgeWater(kit: CityKit, patch: Patch, walkway = false) {
  for (const region of patch.water) {
    const small = areaOf(region[0]) < 60
    const railing = walkway && areaOf(region[0]) >= 2000 // The walkway has its own edge.
    for (const ring of region) {
      kit.fence(ring, 0.7)
      if (!railing) ring.forEach(([x1, z1], i) => {
        const [x2, z2] = ring[(i + 1) % ring.length]
        const length = Math.hypot(x2 - x1, z2 - z1)
        const steps = Math.max(1, Math.round(length / 12))
        for (let s = 0; s < steps; s++) {
          const t = (s + 0.5) / steps
          kit.add('plain', 'box', x1 + (x2 - x1) * t, 0, z1 + (z2 - z1) * t, length / steps + 0.2, small ? 0.6 : 0.72, 0.36, 0xd8c2a4, Math.atan2(-(z2 - z1), x2 - x1))
        }
      })
    }
    if (!small) continue
    // Small water on the map is a fountain.
    const [x, z] = region[0].reduce(([a, b], p) => [a + p[0] / region[0].length, b + p[1] / region[0].length], [0, 0])
    kit.add('plain', 'cylinder', x, 0, z, 0.7, 1, 0.7, 0xe6d3b8)
    kit.add('plain', 'cylinder', x, 1, z, 1.8, 0.16, 1.8, 0xe6d3b8)
    kit.add('glass', 'cone', x, 1.1, z, 0.7, 2, 0.7, 0xd6eef4)
  }
}

export function areaOf(ring: Point[]) {
  let sum = 0
  ring.forEach(([x, z], i) => {
    const [nx, nz] = ring[(i + 1) % ring.length]
    sum += x * nz - nx * z
  })
  return Math.abs(sum) / 2
}
