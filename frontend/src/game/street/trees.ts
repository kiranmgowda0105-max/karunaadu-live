import type { CityKit } from '../world/kit.ts'
import { groundHeight } from '../world/plan.ts'

const TRUNK = 0x74503a
export const GREEN = [0x5f8f4a, 0x729f4e, 0x4f7f4c]
export const DEEP_GREEN = [0x3f6f42, 0x4b7d48, 0x5a8a4a]
export const PINK = [0xf08fb0, 0xf7a8c0, 0xe87ba2]
export const FLAME = [0xe2653a, 0xee7f3f, 0xd9542f]

/** A round leafy tree. Pink ones are like the tabebuia that covers Bengaluru in spring. */
export function tree(kit: CityKit, x: number, z: number, size = 1, leaves: readonly number[] = GREEN) {
  const y = groundHeight(x, z)
  const turn = kit.random() * 6
  const s = size * kit.between(0.88, 1.12)
  kit.add('plain', 'pole', x, y, z, 0.5 * s, 3.4 * s, 0.5 * s, TRUNK)
  kit.stick('plain', [x, y + 2.2 * s, z], [x + Math.cos(turn) * 1.2 * s, y + 3.8 * s, z + Math.sin(turn) * 1.2 * s], 0.2 * s, TRUNK)
  kit.add('leaves', 'ball', x, y + 2.7 * s, z, 4.2 * s, 3.2 * s, 4.2 * s, kit.pick(leaves), turn)
  for (let i = 0; i < 4; i++) {
    const a = turn + i * 1.6
    const wide = kit.between(2.2, 3) * s
    kit.add('leaves', 'ball', x + Math.cos(a) * 1.35 * s, y + (3.1 + (i % 2) * 0.9) * s, z + Math.sin(a) * 1.35 * s, wide, wide * 0.8, wide, kit.pick(leaves), a)
  }
  kit.post(x, z, 0.35 * s)
}

export function palm(kit: CityKit, x: number, z: number, height = 7) {
  const y = groundHeight(x, z)
  kit.add('plain', 'pole', x, y, z, 0.38, height, 0.38, 0x9a7350)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    kit.add('leaves', 'ball', x + Math.cos(a) * 1.4, y + height - 0.4, z + Math.sin(a) * 1.4, 3.1, 0.45, 0.7, 0x6b9a4d, -a)
    kit.stick('plain', [x + Math.cos(a) * 2.6, y + height - 0.2, z + Math.sin(a) * 2.6], [x + Math.cos(a) * 3.5, y + height - 1.3, z + Math.sin(a) * 3.5], 0.3, 0x5f8f4a)
  }
  kit.post(x, z, 0.3)
}
