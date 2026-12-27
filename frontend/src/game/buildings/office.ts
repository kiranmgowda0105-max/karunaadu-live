import { OFFICE_SIGNS } from './names.ts'
import { rooftop } from './rooftop.ts'
import type { Builder } from '../world/site.ts'

/** A small glass office with fins, a planted entrance and parked-in shade. */
export const office = (walls: readonly number[]): Builder => ({
  width: 17,
  depth: 14,
  build(site) {
    const { kit } = site
    const [w, d] = [17, 13]
    const floors = 3 + Math.floor(kit.random() * 3)
    const top = 4 + floors * 3.1
    const wall = kit.pick(walls)
    site.add('plain', 'box', 0, 0, -1.2, w - 2, 4, d - 2.4, 0x6f6a72)
    site.add('glow', 'box', 0, 0.2, d / 2 - 2.36, 7, 3, 0.08, 0xd9b27a)
    for (const a of [-7.6, -4, 4, 7.6]) site.add('plain', 'box', a, 0, d / 2 - 0.6, 0.6, 4, 0.6, 0xe6e0d6)
    site.add('office', 'box', 0, 4, 0, w, top - 4, d, wall)
    for (let a = -w / 2 + 1.7; a < w / 2; a += 3.4) site.add('plain', 'box', a, 4, d / 2 + 0.25, 0.16, top - 4, 0.5, 0xe6e0d6)
    rooftop(site, top, w, d, 0xe6e0d6)
    site.sign(kit.pick(OFFICE_SIGNS), 0, 4.6, d / 2 + 0.56, 5.2, 1.04)
    for (const a of [-6, 6]) {
      site.add('plain', 'box', a, 0, d / 2 + 0.4, 3.2, 0.6, 1, 0xb9ab98)
      site.add('plain', 'ball', a - 0.7, 0.4, d / 2 + 0.4, 1.3, 1.2, 1.1, 0x5f8f4a)
      site.add('plain', 'ball', a + 0.7, 0.4, d / 2 + 0.4, 1.3, 1, 1.1, 0x729f4e)
    }
    site.wall(0, 0, w, d + 1.6)
  },
})
