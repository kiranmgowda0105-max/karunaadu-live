import type { SignText } from '../signs.ts'
import type { Site } from '../world/site.ts'

// Small pieces that every kind of building shares. "out 0" is the face of the wall.

export const LEVEL = 3.2

/** An air conditioner on the wall, with its drip pipe. */
export function airConditioner(site: Site, across: number, y: number) {
  site.add('plain', 'box', across, y, 0.24, 0.95, 0.62, 0.42, 0xe9e5dc)
  site.add('plain', 'cylinder', across - 0.16, y + 0.08, 0.44, 0.44, 0.46, 0.04, 0x6c6a70)
  site.add('plain', 'box', across + 0.6, y - 1.6, 0.05, 0.05, 2, 0.05, 0xd8d0c2)
}

export function balcony(site: Site, across: number, y: number, w: number, color: number, rail: number, plants = false) {
  site.add('plain', 'box', across, y - 0.16, 0.5, w, 0.16, 1, color)
  for (const [up, size] of [[0.86, 0.08], [0.45, 0.05]]) site.add('plain', 'box', across, y + up, 0.96, w, size, size, rail)
  for (const side of [-1, 1]) site.add('plain', 'box', across + side * (w / 2 - 0.04), y + 0.86, 0.5, 0.08, 0.08, 1, rail)
  for (let a = -w / 2 + 0.05; a <= w / 2; a += (w - 0.1) / 5) site.add('plain', 'pole', across + a, y, 0.96, 0.06, 0.88, 0.06, rail)
  if (plants) for (const side of [-0.3, 0.3]) site.add('leaves', 'ball', across + side * w, y + 0.05, 0.7, 0.5, 0.65, 0.5, 0x5f8f4a)
}

/** A thin concrete shade over a window. Old Bengaluru houses all have them. */
export function windowShade(site: Site, across: number, y: number, w: number, color: number) {
  site.add('plain', 'box', across, y, 0.28, w, 0.1, 0.56, color)
}

export function shutter(site: Site, across: number, w: number, color: number) {
  site.add('plain', 'box', across, 0, 0.05, w, 2.7, 0.1, color)
  for (let y = 0.3; y < 2.6; y += 0.45) site.add('plain', 'box', across, y, 0.12, w - 0.1, 0.05, 0.05, 0x6a757c)
  site.add('plain', 'box', across, 2.7, 0.14, w + 0.1, 0.32, 0.3, 0x59636a)
}

/** Stripes of cloth over a shop front. */
export function awning(site: Site, across: number, y: number, w: number, color: number) {
  const strips = Math.max(4, Math.round(w / 0.8))
  for (let i = 0; i < strips; i++) {
    const a = across - w / 2 + ((i + 0.5) * w) / strips
    site.add('plain', 'box', a, y, 0.7, w / strips, 0.1, 1.4, i % 2 ? 0xf6ead2 : color)
    site.add('plain', 'box', a, y - 0.22, 1.38, w / strips, 0.24, 0.05, i % 2 ? 0xf6ead2 : color)
  }
}

/** A board with a frame, at the usual height above a shop. */
export function board(site: Site, text: SignText, across: number, y: number, w: number, h = w / 5) {
  site.add('plain', 'box', across, y - h / 2 - 0.08, 0.1, w + 0.16, h + 0.16, 0.18, 0x4c4047)
  site.sign(text, across, y, 0.22, w, h)
}

export function door(site: Site, across: number, color: number, w = 1.1) {
  site.add('plain', 'box', across, 0, 0.03, w + 0.3, 2.4, 0.08, 0xf0e4cf)
  site.add('plain', 'box', across, 0, 0.08, w, 2.2, 0.08, color)
  site.add('plain', 'box', across, 0, 0.5, w + 0.6, 0.18, 0.9, 0xc9b79f)
}

/** Steps up to a front door. */
export function steps(site: Site, across: number, w: number, count: number, color = 0xcdbba3) {
  for (let i = 0; i < count; i++) site.add('plain', 'box', across, 0, 0.2 + i * 0.32, w, 0.17 * (count - i), 0.36, color)
}

/** An outside staircase up the wall to the first floor. */
export function outsideStairs(site: Site, across: number, color: number) {
  const count = 12
  for (let i = 0; i < count; i++) site.add('plain', 'box', across + i * 0.27, 0, 0.45, 0.28, ((i + 1) * LEVEL) / count, 0.86, color)
  site.add('plain', 'box', across + count * 0.27 + 0.5, LEVEL - 0.14, 0.45, 1.2, 0.14, 0.86, color)
  site.add('plain', 'box', across + count * 0.27 + 0.5, LEVEL, 0.84, 1.2, 0.9, 0.06, color)
  site.wall(across + (count * 0.27) / 2, 0.45, count * 0.27, 0.86, LEVEL)
}

/** A painted compound wall with a gate, for buildings that stand back from the footpath. */
export function compound(site: Site, out: number, color: number, coping: number) {
  const gap = Math.min(1.5, site.width * 0.2)
  const side = site.width / 2 - gap
  if (side < 1) return
  for (const s of [-1, 1]) {
    const middle = s * (gap + side / 2)
    site.add('plain', 'box', middle, 0, out, side, 1.15, 0.2, color)
    site.add('plain', 'box', middle, 1.15, out, side + 0.06, 0.1, 0.32, coping)
    site.wall(middle, out, side, 0.2, 1.2)
    site.add('plain', 'box', s * (site.width / 2), 0, out / 2, 0.2, 1.15, out, color)
    site.wall(s * (site.width / 2), out / 2, 0.2, out, 1.2)
    // Plants look over the wall.
    for (let a = 0.6; a < side; a += 1.3) site.add('leaves', 'ball', s * (gap + a), 0.6, out - 0.6, 1.1, 1, 0.9, a % 2 < 1 ? 0x5f8f4a : site.kit.pick([0xd9577a, 0xe88a3c, 0x729f4e]))
  }
  gate(site, 0, out, color)
}

/** Two gate posts with lamps, and an open gate. */
export function gate(site: Site, across: number, out: number, color: number) {
  for (const side of [-1, 1]) {
    site.add('plain', 'box', across + side * 1.1, 0, out, 0.32, 1.7, 0.32, color)
    site.add('glow', 'ball', across + side * 1.1, 1.72, out, 0.26, 0.26, 0.26, 0xffe0a0)
  }
  // Both halves stand open.
  for (const side of [-1, 1]) for (const y of [0.25, 0.7, 1.15]) site.add('plain', 'box', across + side * 0.95, y, out - 0.5, 0.05, 0.06, 0.95, 0x4b4350)
}

export function flowerBox(site: Site, across: number, w: number, out = 0.5) {
  site.add('plain', 'box', across, 0, out, w, 0.36, 0.5, 0xb5654a)
  for (let i = 0; i < Math.round(w / 0.45); i++) {
    site.add('leaves', 'ball', across - w / 2 + 0.25 + i * 0.45, 0.3, out, 0.46, 0.5, 0.46, i % 2 ? 0x5f8f4a : site.kit.pick([0xe2653a, 0xf08fb0, 0xf2c14e, 0xf6ead2]))
  }
}
