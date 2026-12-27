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

/** A low wall with a gate, painted, for a house with a small yard. */
export function gate(site: Site, across: number, out: number, color: number) {
  for (const side of [-1, 1]) {
    site.add('plain', 'box', across + side * 1.1, 0, out, 0.32, 1.7, 0.32, color)
    site.add('glow', 'ball', across + side * 1.1, 1.72, out, 0.26, 0.26, 0.26, 0xffe0a0)
  }
  for (const y of [0.25, 0.75, 1.25]) site.add('plain', 'box', across, y, out, 1.9, 0.06, 0.05, 0x4b4350)
}

export function flowerBox(site: Site, across: number, w: number, out = 0.5) {
  site.add('plain', 'box', across, 0, out, w, 0.36, 0.5, 0xb5654a)
  for (let i = 0; i < Math.round(w / 0.45); i++) {
    site.add('leaves', 'ball', across - w / 2 + 0.25 + i * 0.45, 0.3, out, 0.46, 0.5, 0.46, i % 2 ? 0x5f8f4a : site.kit.pick([0xe2653a, 0xf08fb0, 0xf2c14e, 0xf6ead2]))
  }
}
