import type { Site } from '../world/site.ts'
import { SHOPS, type Trade } from './names.ts'
import { awning, board, flowerBox, shutter } from './parts.ts'

/** Where a shopkeeper stands, and what they sell. The people of the city use this. */
export type Counter = { x: number; z: number; turn: number; trade: Trade }

const recent: Trade[] = []
const hex = (paint: string) => Number.parseInt(paint.slice(1), 16)

/** One shop, w metres wide, on the ground floor of any building. */
export function shopFront(site: Site, across: number, w: number, counters: Counter[]) {
  const { kit } = site
  let shop = kit.pick(SHOPS)
  // Not the same as the last few shops.
  while (recent.includes(shop.trade)) shop = kit.pick(SHOPS)
  recent.push(shop.trade)
  if (recent.length > 4) recent.shift()
  const text = kit.pick(shop.signs)
  board(site, text, across, 3.5, Math.min(w - 0.3, 5.4))
  if (kit.random() < 0.16) {
    shutter(site, across, w - 0.5, kit.pick([0x8e9aa0, 0x5f8a94, 0xa8856a]))
    return
  }
  // The dark inside, a lit ceiling and a frame.
  site.add('plain', 'box', across, 0, 0.02, w - 0.4, 2.85, 0.06, 0x4d3830)
  site.add('glow', 'box', across, 2.62, 0.1, w - 1, 0.1, 0.1, 0xffe0a0)
  for (const side of [-1, 1]) site.add('plain', 'box', across + side * (w / 2 - 0.14), 0, 0.14, 0.24, 2.9, 0.28, 0xe9dcc6)
  awning(site, across, 2.85, w - 0.2, hex(text.paint) === 0xf3efe4 ? hex(text.ink) : hex(text.paint))
  FRONTS[shop.trade](site, across, w)
  const [x, z] = site.at(across - w * 0.3, 0.62)
  counters.push({ x, z, turn: site.turn, trade: shop.trade })
}

function counter(site: Site, across: number, w: number, color: number) {
  site.add('plain', 'box', across + w * 0.12, 0, 0.5, w * 0.6, 0.92, 0.6, color)
  site.add('plain', 'box', across + w * 0.12, 0.92, 0.5, w * 0.64, 0.06, 0.7, 0xe9dcc6)
}

function shelves(site: Site, across: number, w: number, colors: number[]) {
  for (const y of [1.15, 1.75]) {
    site.add('plain', 'box', across, y - 0.05, 0.14, w - 0.8, 0.05, 0.2, 0xb58a62)
    for (let i = 0; i < 5; i++) site.add('plain', 'box', across - w * 0.36 + (i * w * 0.72) / 4, y, 0.16, w * 0.12, 0.38, 0.16, site.kit.pick(colors))
  }
}

const FRONTS: Record<Trade, (site: Site, across: number, w: number) => void> = {
  bakery(site, across, w) {
    counter(site, across, w, 0xb5654a)
    // A glass case of buns and cakes.
    site.add('glass', 'box', across + w * 0.12, 0.98, 0.5, w * 0.56, 0.5, 0.5, 0xd6e6ea)
    for (let i = 0; i < 5; i++) site.add('plain', 'ball', across - w * 0.1 + i * w * 0.11, 1.5, 0.5, 0.26, 0.2, 0.26, [0xd9a04a, 0xf2d3c0, 0xa8553a][i % 3])
    shelves(site, across, w, [0xd9a04a, 0xf3e0bd, 0xc77a3f])
  },
  tea(site, across, w) {
    counter(site, across, w, 0x2f7d8a)
    site.add('plain', 'cylinder', across, 0.98, 0.5, 0.4, 0.34, 0.4, 0xb9b4ac)
    site.add('plain', 'ball', across, 1.26, 0.5, 0.32, 0.22, 0.32, 0xb9b4ac)
    for (let i = 0; i < 5; i++) site.add('plain', 'cylinder', across + 0.4 + i * 0.16, 0.98, 0.62, 0.09, 0.14, 0.09, 0xc98f5a)
    site.add('plain', 'box', across - w * 0.3, 0.4, 1.1, 1.2, 0.07, 0.36, 0x9a6b4a)
    site.add('plain', 'box', across - w * 0.3, 0, 1.1, 0.9, 0.4, 0.1, 0x6b4634)
  },
  darshini(site, across, w) {
    counter(site, across, w, 0xc8402f)
    // Steel vessels, and a round table for eating while standing.
    for (let i = 0; i < 3; i++) site.add('plain', 'cylinder', across + i * 0.5, 0.98, 0.5, 0.42, 0.42, 0.42, 0xcfd2d4)
    site.add('plain', 'pole', across - w * 0.32, 0, 1.25, 0.09, 1.05, 0.09, 0x6c6a70)
    site.add('plain', 'cylinder', across - w * 0.32, 1.05, 1.25, 0.8, 0.05, 0.8, 0xdfe3e4)
    for (const a of [-0.18, 0.16]) site.add('plain', 'cylinder', across - w * 0.32 + a, 1.1, 1.25, 0.28, 0.03, 0.28, 0x5f8f4a)
    site.post(across - w * 0.32, 1.25, 0.4)
  },
  medical(site, across, w) {
    counter(site, across, w, 0xf3efe4)
    shelves(site, across, w, [0xffffff, 0x8fc1b5, 0x7fa6c9, 0xe9dcc6])
    for (const [cw, ch] of [[0.7, 0.22], [0.22, 0.7]]) site.add('glow', 'box', across + w * 0.38, 2.05 - ch / 2, 0.34, cw, ch, 0.06, 0x3faa66)
  },
  mobile(site, across, w) {
    counter(site, across, w, 0x27466b)
    for (let i = 0; i < 6; i++) site.add('glow', 'box', across - w * 0.3 + i * w * 0.12, 1.3, 0.14, 0.24, 0.44, 0.04, [0x8fd0f0, 0xf0a0c0, 0xa8e0a0][i % 3])
  },
  flowers(site, across, w) {
    for (let i = 0; i < 6; i++) {
      const a = across - w * 0.36 + (i * w * 0.72) / 5
      site.add('plain', 'cylinder', a, 0, 0.75, 0.46, 0.5, 0.46, 0x7a8f94)
      site.add('leaves', 'ball', a, 0.42, 0.75, 0.6, 0.55, 0.6, [0xf2b63c, 0xf6ead2, 0xe2653a, 0xf08fb0, 0xb0305a, 0xf7d95c][i])
      // Garlands hanging from the frame.
      site.add('leaves', 'cylinder', a, 1.5, 0.2, 0.12, 1.05, 0.12, i % 2 ? 0xf2a03c : 0xfaf3e0)
    }
  },
  tailor(site, across, w) {
    for (let i = 0; i < 5; i++) site.add('plain', 'box', across - w * 0.3 + i * w * 0.15, 1.1, 0.16, w * 0.11, 1.2, 0.1, [0xb0305a, 0x2f8f7f, 0xe8a33d, 0x5a4a9a, 0xd9573f][i])
    site.add('plain', 'box', across + w * 0.1, 0.7, 0.6, 1.2, 0.07, 0.55, 0x9a6b4a)
    site.add('plain', 'box', across + w * 0.1, 0, 0.6, 1, 0.7, 0.08, 0x565a5c)
    site.add('plain', 'box', across + w * 0.1, 0.77, 0.6, 0.44, 0.3, 0.16, 0x26282f)
  },
  books(site, across, w) {
    shelves(site, across, w, [0xb5302a, 0x23527a, 0xf1d25c, 0x3f6b45, 0xe9dcc6, 0x6a4a93])
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) site.add('plain', 'box', across - w * 0.2 + i * w * 0.16, 0.5 + j * 0.08, 0.7, 0.34, 0.07, 0.26, site.kit.pick([0xb5302a, 0x23527a, 0xf1d25c, 0x3f6b45]))
    site.add('plain', 'box', across + w * 0.04, 0, 0.7, w * 0.62, 0.5, 0.5, 0x8a5a3c)
  },
  salon(site, across, w) {
    for (const a of [-0.2, 0.2]) {
      site.add('glass', 'box', across + a * w, 1.05, 0.1, 0.9, 1.2, 0.06, 0xcfe0ea)
      site.add('plain', 'box', across + a * w, 0.45, 0.55, 0.6, 0.14, 0.6, 0xb23a5c)
      site.add('plain', 'box', across + a * w, 0.55, 0.82, 0.6, 0.7, 0.12, 0xb23a5c)
      site.add('plain', 'pole', across + a * w, 0, 0.55, 0.1, 0.45, 0.1, 0x9aa0a4)
    }
    for (let i = 0; i < 5; i++) site.add('plain', 'cylinder', across + w * 0.42, 1 + i * 0.2, 0.34, 0.2, 0.2, 0.2, [0xd2483f, 0xf6ead2, 0x35608f][i % 3])
  },
  fruit(site, across, w) {
    for (let i = 0; i < 4; i++) {
      const a = across - w * 0.3 + i * w * 0.2
      site.add('plain', 'box', a, 0, 0.7, w * 0.18, 0.55, 0.8, 0x9a6b4a)
      const color = [0xf2a03c, 0xc8402f, 0xf1d25c, 0x6fa04d][i]
      for (const [da, dout] of [[-0.2, -0.18], [0.2, -0.18], [0, 0.1], [-0.2, 0.25], [0.2, 0.25]]) site.add('plain', 'ball', a + da, 0.5, 0.7 + dout, 0.3, 0.28, 0.3, color)
    }
    site.add('plain', 'ball', across, 1.9, 0.5, 0.3, 0.9, 0.3, 0xf1d25c) // Bananas
  },
  provisions(site, across, w) {
    counter(site, across, w, 0x8a5a3c)
    shelves(site, across, w, [0xd9573f, 0xf2b63c, 0x6fa04d, 0x4f8fb0, 0xf3e0bd])
    for (let i = 0; i < 3; i++) site.add('plain', 'cylinder', across - w * 0.34 + i * 0.5, 0, 1, 0.44, 0.6, 0.44, 0xd9c49a)
    if (site.kit.random() < 0.4) flowerBox(site, across + w * 0.3, 1, 1.1)
  },
}
