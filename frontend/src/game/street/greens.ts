import type { CityKit } from '../world/kit.ts'
import { roadGap, type Point } from '../world/network.ts'
import { inside, type Patch } from '../world/patches.ts'
import { KERB } from '../world/plan.ts'
import { bench } from './furniture.ts'
import { DEEP_GREEN, FLAME, GREEN, palm, PINK, tree } from './trees.ts'

const PETALS = [0xe2653a, 0xf08fb0, 0xf2c14e, 0xfaf3e0, 0xb0305a, 0xf2a03c]

/** A round bed of flowers with a brick edge. */
export function flowerBed(kit: CityKit, x: number, z: number, r: number) {
  const petal = kit.pick(PETALS)
  kit.claim('flowers', x, z, r)
  kit.add('plain', 'cylinder', x, KERB, z, r * 2, 0.22, r * 2, 0xb5654a)
  const count = Math.max(3, Math.round(r * 6))
  for (let i = 0; i < count; i++) {
    const [a, far] = [i * 2.4, r * 0.8 * Math.sqrt((i + 0.5) / count)]
    kit.add('leaves', 'ball', x + Math.cos(a) * far, KERB + 0.12, z + Math.sin(a) * far, 0.5, 0.45, 0.5, i % 3 ? petal : 0x5f8f4a)
  }
}

/** Trees, flower beds and benches inside every park on the map. */
export function* plantGreens(kit: CityKit, patch: Patch): Generator<void> {
  // Parks are full of trees. Yards and open plots get a few, so nothing looks bare.
  for (const region of [...patch.green, ...patch.land]) {
    const yard = !patch.green.includes(region)
    const xs = region[0].map(([x]) => x)
    const zs = region[0].map(([, z]) => z)
    const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
    const area = areaOf(region[0])
    // Tries land outside too when the park is not a rectangle, so count only the ones inside.
    const wanted = Math.min(420, area / (yard ? (patch.id === 'majestic' ? 340 : 480) : patch.id === 'mgroad' ? 420 : 150))
    let planted = 0
    for (let tries = 0; tries < wanted * 5 && planted < wanted; tries++) {
      const [x, z] = [kit.between(minX, maxX), kit.between(minZ, maxZ)]
      if (!inside(region, x, z) || roadGap(x, z) < (yard ? 4 : 1.5) || kit.blocked(x, z, 1.6) || kit.covered(x, z, 3.6)) continue
      planted++
      const plant = () => {
        const dice = kit.random()
        if (dice < 0.14) flowerBed(kit, x, z, kit.between(0.8, 1.9))
        else if (dice < 0.2) bench(kit, x, z, kit.random() * 6)
        else if (dice < 0.27) palm(kit, x, z, kit.between(6, 9))
        else tree(kit, x, z, kit.between(0.9, 1.5), kit.pick([DEEP_GREEN, DEEP_GREEN, DEEP_GREEN, GREEN, GREEN, GREEN, GREEN, PINK, FLAME]))
      }
      // Around the statue nothing grows, but the dice are still thrown, so every other tree stays where it was.
      if (kit.clearings.some((clear) => clear(x, z))) kit.pretend(plant)
      else plant()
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
