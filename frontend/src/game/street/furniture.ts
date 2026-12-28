import type { CityKit } from '../world/kit.ts'
import { AREAS, groundHeight, type AreaId } from '../world/plan.ts'

const METAL = 0x565a5c

/** A street light that leans over the road. toX and toZ point towards the road. */
export function lamp(kit: CityKit, x: number, z: number, toX: number, toZ: number) {
  if (kit.model('street-lamp', x, z, Math.atan2(toX, toZ))) return kit.post(x, z, 0.14)
  const y = groundHeight(x, z)
  kit.add('plain', 'pole', x, y, z, 0.16, 6, 0.16, METAL)
  kit.stick('plain', [x, y + 5.9, z], [x + toX * 1.7, y + 6.3, z + toZ * 1.7], 0.1, METAL)
  kit.add('plain', 'box', x + toX * 1.8, y + 6.24, z + toZ * 1.8, 0.7, 0.14, 0.7, METAL)
  kit.add('glow', 'box', x + toX * 1.8, y + 6.16, z + toZ * 1.8, 0.5, 0.08, 0.5, 0xffd58a)
  kit.post(x, z, 0.14)
}

export function bench(kit: CityKit, x: number, z: number, turn = 0) {
  if (kit.model('street-bench', x, z, turn)) return kit.post(x, z, 0.6)
  const y = groundHeight(x, z)
  kit.add('plain', 'box', x, y + 0.42, z, 1.8, 0.09, 0.5, 0x9a6b4a, turn)
  kit.add('plain', 'box', x - Math.sin(turn) * 0.22, y + 0.6, z - Math.cos(turn) * 0.22, 1.8, 0.4, 0.07, 0x9a6b4a, turn)
  kit.add('plain', 'box', x, y, z, 1.4, 0.42, 0.12, METAL, turn)
  kit.post(x, z, 0.6)
}

/** The big board that tells you which area you are in. turn 0 faces south. */
export function areaBoard(kit: CityKit, id: AreaId, x: number, z: number, turn: number) {
  const area = AREAS.find((a) => a.id === id)!
  const text = { kannada: area.kannada, english: area.english, paint: '#1f5a43', ink: '#fff6df' }
  const y = groundHeight(x, z)
  const [ax, az] = [Math.cos(turn), -Math.sin(turn)]
  if (kit.model('name-board', x, z, turn)) {
    for (const side of [-2.6, 2.6]) kit.post(x + ax * side, z + az * side, 0.35)
    for (const back of [0, Math.PI]) kit.sign(text, x + Math.sin(turn + back) * 0.1, y + 3.64, z + Math.cos(turn + back) * 0.1, 5.7, 1.7, turn + back)
    return
  }
  for (const side of [-2.4, 2.4]) {
    kit.add('plain', 'pole', x + ax * side, y, z + az * side, 0.18, 4.6, 0.18, METAL)
    kit.post(x + ax * side, z + az * side, 0.15)
  }
  kit.add('plain', 'box', x, y + 2.75, z, 5.9, 1.9, 0.12, 0x17382c, turn)
  for (const back of [0, Math.PI]) {
    kit.sign(text, x + Math.sin(turn + back) * 0.08, y + 3.7, z + Math.cos(turn + back) * 0.08, 5.6, 1.7, turn + back)
  }
}

export function busStop(kit: CityKit, x: number, z: number, turn: number) {
  const y = groundHeight(x, z)
  // turn 0 means the open side faces south.
  const [ax, az] = [Math.cos(turn), -Math.sin(turn)]
  const [ox, oz] = [Math.sin(turn), Math.cos(turn)]
  const text = { kannada: 'ಬಸ್ ನಿಲ್ದಾಣ', english: 'Bus Stop', paint: '#c8402f', ink: '#fff3dc' }
  if (kit.model('bus-stop', x, z, turn)) {
    for (const side of [-3.3, 0, 3.3]) kit.post(x + ax * side - ox * 0.8, z + az * side - oz * 0.8, 0.15)
    kit.sign(text, x + ox * 1.02, y + 3.45, z + oz * 1.02, 3.7, 0.84, turn)
    return
  }
  for (const side of [-2.8, 2.8]) {
    kit.add('plain', 'pole', x + ax * side - ox * 0.6, y, z + az * side - oz * 0.6, 0.14, 2.9, 0.14, METAL)
    kit.post(x + ax * side - ox * 0.6, z + az * side - oz * 0.6, 0.15)
  }
  kit.add('plain', 'box', x, y + 2.9, z, 7, 0.16, 2.2, 0xc8402f, turn)
  kit.add('plain', 'box', x - ox * 0.5, y + 0.45, z - oz * 0.5, 4.6, 0.1, 0.5, 0x9a6b4a, turn)
  kit.sign(text, x + ox * 1.12, y + 3.55, z + oz * 1.12, 4.5, 1.1, turn)
}
