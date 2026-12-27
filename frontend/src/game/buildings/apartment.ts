import { APARTMENT_SIGNS } from './names.ts'
import { balcony, rooftop } from './rooftop.ts'
import type { Builder } from '../world/site.ts'

/** A modern tower with stacks of balconies. For HSR. */
export const apartment = (walls: readonly number[]): Builder => ({
  width: 20,
  depth: 14,
  build(site) {
    const { kit } = site
    const [w, d] = [20, 13]
    const floors = 7 + Math.floor(kit.random() * 5)
    const top = 3.6 + floors * 3.1
    const wall = kit.pick(walls)
    const accent = kit.pick([0x3f7f8a, 0xc77a4a, 0x7f8f5a])
    // Parking under the building
    for (const a of [-9, -4.5, 4.5, 9]) for (const o of [-5, 5]) site.add('plain', 'box', a, 0, o, 0.7, 3.6, 0.7, 0xd6cfc4)
    site.add('plain', 'box', 0, 0, -1, 6, 3.6, 8, 0xd6cfc4)
    site.add('glow', 'box', 0, 0.2, 3.02, 2.6, 2.5, 0.06, 0xe9b46a)
    site.add('apartment', 'box', 0, 3.6, 0, w, top - 3.6, d, wall)
    for (const side of [-1, 1]) {
      site.add('plain', 'box', side * 1.7, 3.6, d / 2 + 0.1, 0.5, top - 3.6, 0.5, accent)
      for (let floor = 0; floor < floors; floor++) balcony(site, side * 6, 3.7 + floor * 3.1, d / 2, 5.2, 0xf1ece2, accent)
    }
    site.add('plain', 'box', 0, 3.6, d / 2 + 0.06, 2.9, top - 2.2, 0.16, accent)
    rooftop(site, top, w, d, 0xf1ece2)
    site.sign(kit.pick(APARTMENT_SIGNS), 0, 4.4, d / 2 + 0.4, 4.6, 0.92)
    site.wall(0, 0, w, d)
  },
})
