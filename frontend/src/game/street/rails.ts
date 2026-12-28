import type { CityKit } from '../world/kit.ts'
import { roadGap, walkLine, type Point } from '../world/network.ts'
import type { Patch } from '../world/patches.ts'
import { KERB } from '../world/plan.ts'
import { buildKempegowda } from './kempegowda.ts'

const CONCRETE = 0xc9bfb4
export const DECK = 8.8

/** The raised metro line and the railway tracks, on their real routes. */
export function buildRails(kit: CityKit, patch: Patch, station = false) {
  for (const { raised, points } of patch.rails) (raised ? metro : track)(kit, points)
  for (const place of patch.places) {
    if (place.kind === 'memorial') memorial(kit, place.x, place.z, place.name)
    else if (!station && patch.rails.some((rail) => rail.raised)) platform(kit, patch, place.x, place.z)
  }
}

function metro(kit: CityKit, points: Point[]) {
  // Two tracks are mapped as two lines, each with its own narrow deck.
  walkLine(points, 0, 4, (x, z, dx, dz) => {
    const turn = Math.atan2(dx, dz)
    kit.add('plain', 'box', x + dx * 2, DECK - 0.9, z + dz * 2, 4.4, 0.9, 4.15, CONCRETE, turn)
    for (const side of [-1, 1]) {
      kit.add('plain', 'box', x + dx * 2 + dz * side * 2.1, DECK, z + dz * 2 - dx * side * 2.1, 0.18, 0.9, 4.15, 0xddd4c8, turn)
      kit.add('plain', 'box', x + dx * 2 + dz * side * 0.7, DECK, z + dz * 2 - dx * side * 0.7, 0.1, 0.14, 4.15, 0x6e6a70, turn)
    }
  })
  walkLine(points, 8, 22, (x, z, dx, dz) => {
    const turn = Math.atan2(dx, dz)
    if (roadGap(x, z) > 0.7 && !kit.blocked(x, z, 0.8)) return pillar(kit, x, z)
    // Over a road: one pillar on each footpath, with a beam across, so traffic passes below.
    const feet = [1, -1].map((side) => {
      for (let out = 1; out < 13; out += 0.5) {
        const [px, pz] = [x + dz * side * out, z - dx * side * out]
        if (roadGap(px, pz) > 0.7 && !kit.blocked(px, pz, 0.7)) return { px, pz, out: out * side }
      }
      return null
    })
    if (!feet[0] || !feet[1]) return
    for (const foot of feet) pillar(kit, foot!.px, foot!.pz)
    const middle = (feet[0].out + feet[1].out) / 2
    kit.add('plain', 'box', x + dz * middle, DECK - 1.9, z - dx * middle, feet[0].out - feet[1].out + 1.4, 1, 1.5, CONCRETE, turn)
  })
}

function pillar(kit: CityKit, x: number, z: number) {
  if (kit.blocked(x, z, 0.9)) return // The neighbouring track already has one here.
  kit.add('plain', 'cylinder', x, 0, z, 1.2, DECK - 0.9, 1.2, CONCRETE)
  kit.add('plain', 'cylinder', x, 0, z, 1.5, 0.8, 1.5, 0xe2c23f)
  kit.post(x, z, 0.75)
}

/** A curved white roof over the tracks where the station is. */
function platform(kit: CityKit, patch: Patch, x: number, z: number) {
  let best = { gap: Infinity, x: 0, z: 0, dx: 1, dz: 0 }
  for (const rail of patch.rails) {
    if (rail.raised) walkLine(rail.points, 0, 2, (px, pz, dx, dz) => {
      const gap = Math.hypot(px - x, pz - z)
      if (gap < best.gap) best = { gap, x: px, z: pz, dx, dz }
    })
  }
  if (best.gap > 40) return
  const turn = Math.atan2(best.dx, best.dz)
  for (let i = -7; i <= 7; i++) {
    const [cx, cz] = [best.x + best.dx * i * 4, best.z + best.dz * i * 4]
    kit.add('plain', 'box', cx, DECK + 4.6, cz, 13, 0.25, 3.7, i % 2 ? 0xf6f0e2 : 0xd9c4e6, turn)
    for (const side of [-1, 1]) {
      kit.add('plain', 'box', cx + best.dz * side * 5.6, DECK, cz - best.dx * side * 5.6, 0.25, 4.6, 0.25, 0x7b4f8c, turn)
      kit.add('plain', 'box', cx + best.dz * side * 6.2, DECK + 3.9, cz - best.dx * side * 6.2, 0.2, 1, 3.7, 0x7b4f8c, turn)
    }
  }
  const text = { kannada: 'ಮೆಟ್ರೋ ನಿಲ್ದಾಣ', english: 'Metro Station', paint: '#5a2f72', ink: '#fff3dc' }
  for (const side of [-1, 1]) kit.sign(text, best.x + best.dz * side * 6.4, DECK + 3, best.z - best.dx * side * 6.4, 10, 2, Math.atan2(best.dz * side, -best.dx * side))
}

function track(kit: CityKit, points: Point[]) {
  walkLine(points, 0.5, 0.9, (x, z, dx, dz) => kit.add('plain', 'box', x, KERB, z, 2.5, 0.12, 0.28, 0x7a6a5e, Math.atan2(dx, dz)))
  walkLine(points, 0, 4, (x, z, dx, dz) => {
    for (const side of [-0.75, 0.75]) kit.add('plain', 'box', x + dx * 2 + dz * side, KERB + 0.12, z + dz * 2 - dx * side, 0.1, 0.14, 4.1, 0x6e6a70, Math.atan2(dx, dz))
  })
  // A waiting train.
  walkLine(points, 14, 15.5, (x, z, dx, dz, along) => {
    if (along > 95 || roadGap(x, z) < 9 || kit.blocked(x, z, 1.6)) return
    const turn = Math.atan2(dx, dz)
    kit.add('plain', 'box', x, KERB + 0.9, z, 2.9, 2.7, 14.6, 0x2f5f9a, turn)
    kit.add('plain', 'box', x, KERB + 2.2, z, 2.96, 0.7, 13.6, 0xf3e6cd, turn)
    kit.add('plain', 'box', x, KERB + 3.6, z, 2.7, 0.35, 14.4, 0xb9b4ac, turn)
    for (let i = -5; i <= 5; i++) kit.add('glass', 'box', x + dx * i * 1.2, KERB + 2.25, z + dz * i * 1.2, 3, 0.55, 0.75, 0x3c4a58, turn)
    for (const end of [-5, 5]) kit.add('plain', 'box', x + dx * end, KERB + 0.2, z + dz * end, 2.2, 0.8, 2.6, 0x3a343c, turn)
    const at = (a: number, o: number): Point => [x + dx * a + dz * o, z + dz * a - dx * o]
    kit.fence([at(-7.3, -1.5), at(7.3, -1.5), at(7.3, 1.5), at(-7.3, 1.5)], 3.8)
  })
}

const NAMES: [RegExp, string, string][] = [
  [/Ambedkar/, 'ಡಾ. ಬಿ.ಆರ್. ಅಂಬೇಡ್ಕರ್', 'Dr. B.R. Ambedkar'], [/Gandhi/, 'ಮಹಾತ್ಮ ಗಾಂಧಿ', 'Mahatma Gandhi'],
  [/Basaveshwara/, 'ಬಸವೇಶ್ವರ', 'Basaveshwara'], [/Nehru/, 'ಜವಾಹರಲಾಲ್ ನೆಹರು', 'Jawaharlal Nehru'], [/Bose/, 'ಸುಭಾಷ್ ಚಂದ್ರ ಬೋಸ್', 'Subhash Chandra Bose'],
  [/Bhuvaneshwari/, 'ಭುವನೇಶ್ವರಿ', 'Bhuvaneshwari'], [/Vivekananda/, 'ಸ್ವಾಮಿ ವಿವೇಕಾನಂದ', 'Swami Vivekananda'],
]

/** A plain stone memorial with the name on it. We don't try to copy the statue. Kempegowda has a statue that we designed. */
function memorial(kit: CityKit, x: number, z: number, name: string) {
  if (/Kempegowda/.test(name)) return buildKempegowda(kit, x, z)
  const known = NAMES.find(([match]) => match.test(name))
  if (!known || roadGap(x, z) < 2 || kit.blocked(x, z, 2)) return
  for (let i = 0; i < 3; i++) kit.add('plain', 'box', x, KERB + i * 0.2, z, 4.4 - i * 0.8, 0.2, 4.4 - i * 0.8, 0xd8c2a4)
  kit.add('plain', 'box', x, KERB + 0.6, z, 1.9, 2.1, 1.9, 0x9a6b52)
  kit.add('plain', 'box', x, KERB + 2.7, z, 2.2, 0.2, 2.2, 0xd8c2a4)
  kit.add('plain', 'pole', x, KERB + 2.9, z, 0.7, 3, 0.7, 0xf2b63c)
  kit.add('plain', 'ball', x, KERB + 5.7, z, 0.9, 0.9, 0.9, 0xf2b63c)
  const text = { kannada: known[1], english: known[2], paint: '#6b3a2a', ink: '#ffe9b8' }
  for (const turn of [0, 1, 2, 3]) kit.sign(text, x + Math.sin(turn * 1.5708) * 0.97, KERB + 1.8, z + Math.cos(turn * 1.5708) * 0.97, 1.8, 0.6, turn * 1.5708)
  kit.post(x, z, 2)
}
