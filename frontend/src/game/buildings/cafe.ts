import { CAFE_SIGNS } from './names.ts'
import { rooftop } from './rooftop.ts'
import type { Builder } from '../world/site.ts'

const UMBRELLAS = [0xe9724c, 0x3f8f86, 0xf2c14e, 0xf4e9d6]

/** A cafe: big glass front, seating outside, plants and string lights. */
export const cafe = (walls: readonly number[]): Builder => ({
  width: 13,
  depth: 13,
  build(site) {
    const { kit } = site
    const front = 3.2 // The building stands behind a small terrace.
    const wall = kit.pick(walls)
    site.add('plain', 'box', 0, 0, -2, 13, 4, 9, wall)
    site.add('glow', 'box', 0, 0.5, front - 0.75, 9.6, 2.7, 0.06, 0xe8a75c)
    site.add('glass', 'box', 3.2, 0.5, front - 0.7, 2.9, 2.7, 0.06, 0x6b5a5a)
    for (let a = -4.8; a <= 4.9; a += 1.6) site.add('plain', 'box', a, 0.4, front - 0.62, 0.12, 2.9, 0.12, 0x2f2a2c)
    site.add('plain', 'box', 0, 3.3, front - 0.2, 12.4, 0.16, 1.7, 0x5a3d2e)
    site.sign(kit.pick(CAFE_SIGNS), 0, 4.15, front + 0.1, 6.5, 1.3)
    site.add('plain', 'box', 0, 3.5, front - 0.2, 6.7, 1.45, 0.5, 0x2f2a2c)
    site.add('office', 'box', 0, 4, -2, 13, 3.1, 9, wall)
    rooftop(site, 7.1, 13, 9, 0xe8dcc8)

    site.add('plain', 'box', 0, 0, 4.4, 13, 0.12, 4.2, 0x9a6b4a) // Wooden deck
    for (const a of [-4, 0, 4]) {
      if (a === 0) continue
      site.add('plain', 'pole', a, 0.1, 4.6, 0.08, 2.5, 0.08, 0xe9e2d6)
      site.add('plain', 'cone', a, 2.2, 4.6, 2.9, 0.75, 2.9, kit.pick(UMBRELLAS))
      site.add('plain', 'cylinder', a, 0.75, 4.6, 1, 0.07, 1, 0xe9e2d6)
      for (const side of [-1, 1]) {
        site.add('plain', 'box', a + side * 0.95, 0.1, 4.6, 0.42, 0.45, 0.42, 0x3f3a3c)
        site.add('plain', 'box', a + side * 1.14, 0.5, 4.6, 0.06, 0.5, 0.42, 0x3f3a3c)
      }
      site.post(a, 4.6, 1)
    }
    for (const side of [-1, 1]) {
      for (const out of [3.4, 6]) {
        site.add('plain', 'box', side * 6, 0.1, out, 0.7, 0.55, 0.7, 0xb35c3c)
        site.add('plain', 'ball', side * 6, 0.5, out, 1.1, 1.2, 1.1, 0x5f8f4a)
      }
      site.add('plain', 'pole', side * 6.2, 0, 6.2, 0.09, 3.3, 0.09, 0x3f3a3c)
      site.post(side * 6.1, 6, 0.35)
    }
    // String lights hang in a shallow curve.
    for (let i = 0; i <= 14; i++) {
      const a = -6.2 + (i * 12.4) / 14
      site.add('glow', 'ball', a, 2.65 + (a / 6.2) ** 2 * 0.55, 6.2, 0.13, 0.13, 0.13, 0xffd58a)
    }
    site.wall(0, -2, 13, 9)
  },
})
