import { airConditioner, balcony, rooftop } from './rooftop.ts'
import { shopFront } from './shop.ts'
import { SHOP_SIGNS } from './names.ts'
import type { Builder } from '../world/site.ts'

/** Narrow, stained and packed close together, with boards sticking out. For Majestic. */
export const oldBuilding = (walls: readonly number[]): Builder => ({
  width: 8.6,
  depth: 13,
  build(site) {
    const { kit } = site
    const [w, d] = [8.6, 13]
    const floors = 2 + Math.floor(kit.random() * 3)
    const base = 4.8
    const top = base + floors * 3.1
    const wall = kit.pick(walls)
    site.add('plain', 'box', 0, 0, -0.5, w, base, d - 1, wall)
    shopFront(site, 0, d / 2, w - 0.3, kit.random() < 0.85)
    site.add('old', 'box', 0, base, 0, w, top - base, d, wall)
    for (let floor = 0; floor < floors; floor++) {
      site.add('plain', 'box', 0, base + floor * 3.1 - 0.1, d / 2 + 0.12, w + 0.2, 0.2, 0.4, 0xd9c7a8)
      if (kit.random() < 0.45) balcony(site, 0, base + floor * 3.1 + 0.1, d / 2, w * 0.8, 0xd9c7a8, 0x3f5a50)
      else if (kit.random() < 0.6) airConditioner(site, 0.2, base + floor * 3.1 + 1.1, d / 2)
    }
    if (kit.random() < 0.6) {
      const side = kit.random() < 0.5 ? -1 : 1
      const y = base + 1.6
      site.sideSign(kit.pick(SHOP_SIGNS), side * (w / 2 - 0.5), y, d / 2 + 1.5, 2.6, 0.9)
      site.add('plain', 'box', side * (w / 2 - 0.5), y + 0.5, d / 2 + 1.4, 0.05, 0.06, 2.8, 0x3f3a40)
    }
    rooftop(site, top, w, d, 0xd9c7a8)
    site.wall(0, 0, w, d)
  },
})
