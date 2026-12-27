import type { CityKit } from '../world/kit.ts'
import { groundHeight } from '../world/plan.ts'

const TRUNK = 0xe0cdb8
export const GREEN = [0x6a8648, 0x7a9150, 0x5f7c44]
export const DEEP_GREEN = [0x4a6a3c, 0x567444, 0x627d49]
export const PINK = [0xe78fb4, 0xeea8c4, 0xdc7ba4]
export const FLAME = [0xd2532c, 0xdc6a34, 0xc44526]

/** A round leafy tree. Pink ones are like the tabebuia that covers Bengaluru in spring. */
export function tree(kit: CityKit, x: number, z: number, size = 1, leaves: readonly number[] = GREEN) {
  const y = groundHeight(x, z)
  const turn = kit.random() * 6
  const s = size * kit.between(0.88, 1.12)
  kit.add('bark', 'pole', x, y, z, 0.46 * s, 3.6 * s, 0.46 * s, TRUNK)
  for (const [a, up] of [[turn, 1.9], [turn + 2.2, 2.2], [turn + 4.1, 2]]) kit.stick('bark', [x, y + up * s, z], [x + Math.cos(a) * 1.5 * s, y + (up + 2) * s, z + Math.sin(a) * 1.5 * s], 0.2 * s, TRUNK)
  kit.add('leaves', 'ball', x, y + 2.7 * s, z, 4.4 * s, 3.8 * s, 4.4 * s, kit.pick(leaves), turn)
  for (let i = 0; i < 5; i++) {
    const a = turn + i * 1.26
    const wide = kit.between(2.8, 3.8) * s
    kit.add('leaves', 'ball', x + Math.cos(a) * 1.6 * s, y + (2.9 + (i % 2) * 1.3) * s, z + Math.sin(a) * 1.6 * s, wide, wide * 0.8, wide, kit.pick(leaves), a)
  }
  kit.post(x, z, 0.35 * s)
}

export function palm(kit: CityKit, x: number, z: number, height = 7) {
  const y = groundHeight(x, z)
  kit.add('bark', 'pole', x, y, z, 0.34, height, 0.34, 0xd8c4a8)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    kit.add('leaves', 'ball', x + Math.cos(a) * 1.4, y + height - 0.4, z + Math.sin(a) * 1.4, 3.1, 0.45, 0.7, 0x7da653, -a)
    kit.stick('plain', [x + Math.cos(a) * 2.6, y + height - 0.2, z + Math.sin(a) * 2.6], [x + Math.cos(a) * 3.5, y + height - 1.3, z + Math.sin(a) * 3.5], 0.3, 0x5f8f4a)
  }
  kit.post(x, z, 0.3)
}
