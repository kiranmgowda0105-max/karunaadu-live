import { airConditioner, balcony, rooftop } from './rooftop.ts'
import { shopFront } from './shop.ts'
import type { Builder } from '../world/site.ts'

/** Four to six floors of homes, often with a shop below. */
export const flats = (walls: readonly number[], withShop = false): Builder => ({
  width: 13,
  depth: 12,
  build(site) {
    const { kit } = site
    const [w, d] = [13, 12]
    const wall = kit.pick(walls)
    const floors = 3 + Math.floor(kit.random() * 3)
    const base = withShop ? 4.8 : 0
    const top = base + floors * 3.1
    if (withShop) {
      site.add('plain', 'box', 0, 0, -0.5, w, base, d - 1, wall)
      shopFront(site, -w / 4, d / 2, w / 2 - 0.3, kit.random() < 0.8)
      shopFront(site, w / 4, d / 2, w / 2 - 0.3, kit.random() < 0.6)
    }
    site.add('flats', 'box', 0, base, 0, w, top - base, d, wall)
    const side = kit.random() < 0.5 ? -1 : 1
    for (let floor = withShop ? 0 : 1; floor < floors; floor++) {
      balcony(site, side * w * 0.25, base + floor * 3.1 + 0.1, d / 2, w * 0.42, 0xefe2cb, 0x4c4550)
      if (kit.random() < 0.5) airConditioner(site, -side * w * 0.08, base + floor * 3.1 + 1.2, d / 2)
    }
    // A band of a second colour, common on newer flats here.
    site.add('plain', 'box', -side * (w / 2 - 0.6), base, d / 2 + 0.02, 1, top - base, 0.12, kit.pick([0xb5533c, 0x7d8f9a, 0xe2a33d]))
    rooftop(site, top, w, d, 0xefe2cb)
    if (!withShop) {
      site.add('plain', 'box', 0, 0, d / 2 + 0.05, 2.2, 2.5, 0.15, 0x6b4634)
      site.add('plain', 'box', 0, 2.6, d / 2 + 0.6, 3, 0.15, 1.3, 0xefe2cb)
    }
    site.wall(0, 0, w, d)
  },
})
