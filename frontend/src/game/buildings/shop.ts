import { SHOP_SIGNS } from './names.ts'
import { airConditioner, rooftop } from './rooftop.ts'
import type { Builder, Site } from '../world/site.ts'

const GOODS = [0xd9573f, 0xf2b63c, 0x6fa04d, 0xe98a3a, 0x9b5fa5, 0x4f8fb0]

/** An open shop front with a counter, goods, a striped awning and a board. Also used under old buildings. */
export function shopFront(site: Site, across: number, out: number, w: number, open: boolean) {
  const { kit } = site
  const sign = kit.pick(SHOP_SIGNS)
  if (open) {
    site.add('plain', 'box', across, 0, out - 0.9, w - 0.6, 2.9, 0.1, 0x5d4338)
    site.add('glow', 'box', across, 2.6, out - 0.5, w - 1.4, 0.1, 0.3, 0xffe0a0)
    site.add('plain', 'box', across, 0, out + 0.1, w * 0.62, 0.95, 0.7, 0x8a5a3c)
    site.wall(across, out + 0.1, w * 0.62, 0.8, 1)
    for (let i = 0; i < 6; i++) {
      const a = across - w * 0.27 + (i * w * 0.54) / 5
      site.add('plain', 'ball', a, 0.93, out + 0.12, 0.42, 0.36, 0.42, kit.pick(GOODS))
      site.add('plain', 'box', a, 1.5, out - 0.75, 0.6, 0.7, 0.2, kit.pick(GOODS))
    }
  } else {
    // A rolled-down metal shutter.
    site.add('plain', 'box', across, 0, out - 0.06, w - 0.8, 2.8, 0.14, 0x8e9aa0)
    for (let y = 0.25; y < 2.7; y += 0.4) site.add('plain', 'box', across, y, out + 0.03, w - 0.9, 0.06, 0.06, 0x727d84)
  }
  const stripe = Number.parseInt(sign.paint.slice(1), 16)
  const strips = Math.round(w / 1.1)
  for (let i = 0; i < strips; i++) {
    site.add('plain', 'box', across - w / 2 + ((i + 0.5) * w) / strips, 2.92, out + 0.8, w / strips, 0.12, 1.7, i % 2 ? 0xf6ead2 : stripe)
  }
  site.sign(sign, across, 3.95, out + 0.3, w - 0.4, (w - 0.4) / 5)
  site.add('plain', 'box', across, 3.05, out + 0.1, w - 0.2, 1.8, 0.34, 0x4c4047)
}

/** A small two or three floor building with a shop at the bottom. */
export const shop = (walls: readonly number[]): Builder => ({
  width: 10,
  depth: 11,
  build(site) {
    const { kit } = site
    const [w, d] = [10, 11]
    const top = 4.2 + 3.1 * (kit.random() < 0.5 ? 1 : 2)
    const wall = kit.pick(walls)
    // The ground floor is set back a little, so the shop looks open.
    site.add('plain', 'box', 0, 0, -0.5, w, 4.2, d - 1, wall)
    for (const side of [-1, 1]) site.add('plain', 'box', side * (w / 2 - 0.15), 0, d / 2 - 0.5, 0.3, 4.2, 1, wall)
    site.add('flats', 'box', 0, 4.2, 0, w, top - 4.2, d, wall)
    shopFront(site, 0, d / 2, w - 0.6, kit.random() < 0.8)
    if (kit.random() < 0.7) airConditioner(site, w / 2 - 1.1, 5.3, d / 2)
    rooftop(site, top, w, d, 0xefe2cb)
    site.wall(0, 0, w, d)
  },
})
