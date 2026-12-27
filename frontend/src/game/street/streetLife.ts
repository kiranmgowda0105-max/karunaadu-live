import type { CityKit } from '../world/kit.ts'
import { BLOCKS, KERB, type AreaId, type Block, type Side } from '../world/plan.ts'

const CONCRETE = 0xb5a898
const WIRE = 0x2b2630

/** How crowded the kerb is in each area, from 0 to 1. */
const PARKING: Record<AreaId, number> = { majestic: 0.6, indiranagar: 0.55, centre: 0.4, koramangala: 0.35, hsr: 0.25 }

const POSTERS = [
  { kannada: 'ಕನ್ನಡ ಕಲಿಯಿರಿ', english: 'Learn Kannada', paint: '#f4c23f', ink: '#8c1f1f' },
  { kannada: 'ಸಂಗೀತ ಸಂಜೆ', english: 'Music Evening', paint: '#3a2f66', ink: '#ffd98a' },
  { kannada: 'ಯಕ್ಷಗಾನ', english: 'Yakshagana', paint: '#b5302a', ink: '#ffe9b8' },
  { kannada: 'ಕ್ರಿಕೆಟ್ ಪಂದ್ಯ', english: 'Cricket Match', paint: '#2f6b45', ink: '#fff3dc' },
]

/** Poles, wires, posters, junction boxes and parked scooters, for every block. */
export function buildStreetLife(kit: CityKit) {
  for (const block of BLOCKS) {
    // Wires run along two sides only, or the sky would be full of them.
    for (const side of ['north', 'west'] as const) if (block.streets.includes(side)) wires(kit, block, side)
    for (const side of block.streets) parkedScooters(kit, block, side)
  }
}

/** Turns "metres along the kerb" and "metres in from the kerb" into a place on the map. */
function kerb(block: Block, side: Side) {
  const alongX = side === 'north' || side === 'south'
  const [from, to] = alongX ? [block.minX, block.maxX] : [block.minZ, block.maxZ]
  const at = (along: number, inward: number): [number, number] => {
    if (side === 'north') return [along, block.minZ + inward]
    if (side === 'south') return [along, block.maxZ - inward]
    if (side === 'west') return [block.minX + inward, along]
    return [block.maxX - inward, along]
  }
  const facing = { north: Math.PI, south: 0, west: -Math.PI / 2, east: Math.PI / 2 }[side]
  return { from, to, at, facing, alongX }
}

function wires(kit: CityKit, block: Block, side: 'north' | 'west') {
  const { from, to, at, facing, alongX } = kerb(block, side)
  const count = Math.max(2, Math.round((to - from) / 24))
  const spots = Array.from({ length: count + 1 }, (_, i) => from + 3 + ((to - from - 6) * i) / count)
  const arm = alongX ? [0, 1] : [1, 0]
  spots.forEach((along, i) => {
    const [x, z] = at(along, 0.55)
    kit.add('plain', 'pole', x, 0, z, 0.26, 8.4, 0.26, CONCRETE)
    kit.post(x, z, 0.16)
    for (const y of [7.4, 8]) kit.add('plain', 'box', x, y, z, alongX ? 0.1 : 1.6, 0.1, alongX ? 1.6 : 0.1, 0x6b5a50)
    if (i % 3 === 1) {
      kit.add('plain', 'box', x, 4.6, z, 0.5, 0.75, 0.45, 0x8d9499) // Junction box
      kit.add('plain', 'cylinder', x, 5.6, z, 0.75, 1, 0.75, 0x7f8a86)
    }
    if (kit.random() < 0.6) {
      const poster = kit.pick(POSTERS)
      const [px, pz] = [x + Math.sin(facing) * 0.16, z + Math.cos(facing) * 0.16]
      for (const back of [0, Math.PI]) kit.sign(poster, px + Math.sin(facing + back) * 0.04, 2.5, pz + Math.cos(facing + back) * 0.04, 1.5, 0.75, facing + back)
      kit.add('plain', 'box', px, 2.1, pz, alongX ? 1.56 : 0.05, 0.8, alongX ? 0.05 : 1.56, 0x4b4350)
    }
    if (i === 0) return
    // Each wire hangs a little lower in the middle.
    const [x0, z0] = at(spots[i - 1], 0.55)
    for (const [offset, y] of [[-0.7, 8.1], [0, 8.1], [0.7, 8.1], [-0.5, 7.5], [0.5, 7.5]]) {
      const sag = kit.between(0.35, 0.9)
      const point = (t: number): [number, number, number] => [
        x0 + (x - x0) * t + arm[0] * offset, y - Math.sin(t * Math.PI) * sag, z0 + (z - z0) * t + arm[1] * offset,
      ]
      for (let s = 0; s < 4; s++) kit.stick('wire', point(s / 4), point((s + 1) / 4), 0.035, WIRE)
    }
  })
}

function parkedScooters(kit: CityKit, block: Block, side: Side) {
  const { from, to, at, facing } = kerb(block, side)
  // Rows of three to five, parked at a slant as people do here.
  for (let along = from + 9; along < to - 9; along += 13) {
    if (kit.random() > PARKING[block.area]) continue
    const count = 3 + Math.floor(kit.random() * 3)
    for (let i = 0; i < count; i++) {
      const [x, z] = at(along + i * 0.85, 3.2)
      if (kit.blocked(x, z, 0.55)) continue
      const slant = 0.35 + kit.between(-0.12, 0.12)
      kit.add('painted', kit.pick(['scooterRed', 'scooterBlue', 'scooterCream'] as const), x, KERB, z, 1, 1, 1, 0xffffff, facing + slant)
      kit.post(x, z, 0.55)
    }
  }
}
