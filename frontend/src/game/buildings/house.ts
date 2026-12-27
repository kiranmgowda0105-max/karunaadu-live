import { balcony } from './rooftop.ts'
import type { Builder } from '../world/site.ts'

/** A family house behind a low wall, with a gate, a small garden and a tiled roof. */
export const house = (walls: readonly number[]): Builder => ({
  width: 13,
  depth: 13,
  build(site) {
    const { kit } = site
    const wall = kit.pick(walls)
    const roof = kit.pick([0xb84f38, 0xc4603f, 0xa5483a])
    const two = kit.random() < 0.6
    const top = two ? 6.2 : 3.1
    site.add('flats', 'box', 0, 0, -1.6, 10, top, 9, wall)
    if (kit.random() < 0.65) {
      site.add('plain', 'roof', 0, top, -1.6, 11.4, 2.7, 10.4, roof)
    } else {
      site.add('plain', 'box', 0, top, -1.6, 10.4, 0.7, 9.4, 0xefe2cb)
      site.add('plain', 'cylinder', 2.4, top + 0.7, -3, 1.4, 1.4, 1.4, 0x26282f)
    }
    // Porch
    site.add('plain', 'box', -2.4, 2.75, 4, 4.4, 0.22, 2.6, roof)
    for (const a of [-4.4, -0.4]) site.add('plain', 'cylinder', a, 0, 5, 0.26, 2.8, 0.26, 0xf4ead6)
    site.add('plain', 'box', -2.4, 0, 2.95, 1.2, 2.3, 0.12, 0x6b3f2c)
    if (two) balcony(site, 2.5, 3.2, 2.9, 4, 0xefe2cb, 0x5c5560)
    // Compound wall and gate
    for (const side of [-1, 1]) {
      site.add('plain', 'box', side * 4.1, 0, 6.3, 4.4, 1.25, 0.22, wall)
      site.add('plain', 'box', side * 4.1, 1.25, 6.3, 4.5, 0.1, 0.34, 0xefe2cb)
      site.add('plain', 'box', side * 1.75, 0, 6.3, 0.42, 1.7, 0.42, 0xefe2cb)
      site.add('glow', 'ball', side * 1.75, 1.7, 6.3, 0.26, 0.26, 0.26, 0xffd58a)
      site.wall(side * 4.1, 6.3, 4.6, 0.4, 1.4)
    }
    for (let a = -1.4; a <= 1.45; a += 0.35) site.add('plain', 'box', a, 0.1, 6.3, 0.05, 1.15, 0.05, 0x3f3a40)
    site.add('plain', 'box', 0, 0.65, 6.3, 3, 0.06, 0.06, 0x3f3a40)
    site.wall(0, 6.3, 3.4, 0.3, 1.3)
    for (const a of [3.2, 5]) site.add('plain', 'ball', a, 0, 4.6, 1.4, 1.2, 1.3, kit.pick([0x5f8f4a, 0x729f4e, 0xd97a93]))
    site.wall(0, -1.6, 10, 9)
  },
})
