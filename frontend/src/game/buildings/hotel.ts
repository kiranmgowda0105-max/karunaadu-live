import { HOTEL_SIGNS } from './names.ts'
import { airConditioner, rooftop } from './rooftop.ts'
import type { Builder } from '../world/site.ts'

/** A tall hotel with a glowing entrance and a big board on the roof. */
export const hotel = (walls: readonly number[]): Builder => ({
  width: 15,
  depth: 14,
  build(site) {
    const { kit } = site
    const [w, d] = [15, 14]
    const floors = 6 + Math.floor(kit.random() * 3)
    const top = 4.6 + floors * 3.1
    const wall = kit.pick(walls)
    const sign = kit.pick(HOTEL_SIGNS)
    site.add('plain', 'box', 0, 0, -0.4, w, 4.6, d - 0.8, 0x6b4a42)
    site.add('glow', 'box', 0, 0.2, d / 2 - 0.74, 6.4, 3, 0.08, 0xe9a452)
    for (const a of [-3.2, -1.07, 1.07, 3.2]) site.add('plain', 'box', a, 0, d / 2 - 0.6, 0.2, 3.4, 0.2, 0xe0b252)
    site.add('plain', 'box', 0, 3.5, d / 2 + 0.8, 9, 0.45, 3, 0xe0b252)
    for (const a of [-4.1, 4.1]) {
      site.add('plain', 'cylinder', a, 0, d / 2 + 1.9, 0.35, 3.5, 0.35, 0xf1e6cf)
      site.post(a, d / 2 + 1.9, 0.2)
    }
    site.add('flats', 'box', 0, 4.6, 0, w, top - 4.6, d, wall)
    for (let floor = 0; floor < floors; floor++) {
      site.add('plain', 'box', 0, 4.5 + floor * 3.1, d / 2 + 0.1, w + 0.15, 0.16, 0.3, 0xf1e6cf)
      for (const a of [-4.8, 1.6]) if (kit.random() < 0.6) airConditioner(site, a, 5.3 + floor * 3.1, d / 2)
    }
    rooftop(site, top, w, d, 0xf1e6cf)
    site.sign(sign, 0, top + 2.6, d / 2 - 0.3, 11, 2.75)
    site.add('plain', 'box', 0, top + 1.1, d / 2 - 0.55, 11.3, 3, 0.3, 0x3f3a40)
    site.sideSign(sign, w / 2 - 0.4, 9, d / 2 + 2, 3.4, 0.85)
    site.add('plain', 'box', w / 2 - 0.4, 9.5, d / 2 + 1.8, 0.06, 0.06, 3.6, 0x3f3a40)
    site.wall(0, 0, w, d)
  },
})
