import type { Site } from '../world/site.ts'

/** What you see on almost every Bengaluru roof: a low wall, a stair room and black water tanks. */
export function rooftop(site: Site, top: number, w: number, d: number, trim: number) {
  const { kit } = site
  site.add('plain', 'box', 0, top, 0, w + 0.3, 0.22, d + 0.3, trim)
  for (const side of [-1, 1]) {
    site.add('plain', 'box', 0, top, side * (d / 2 - 0.05), w + 0.1, 0.95, 0.18, trim)
    site.add('plain', 'box', side * (w / 2 - 0.05), top, 0, 0.18, 0.95, d - 0.2, trim)
  }
  const left = kit.random() < 0.5 ? -1 : 1
  site.add('plain', 'box', left * w * 0.24, top, -d * 0.18, 3, 2.6, 3.4, trim)
  site.add('plain', 'box', left * w * 0.24, top + 2.6, -d * 0.18, 3.5, 0.18, 3.9, 0xb9ab98)
  for (let i = 0; i < 2; i++) {
    const a = -left * w * (0.14 + i * 0.17)
    site.add('plain', 'box', a, top + 0.2, -d * 0.2, 1.7, 0.7, 1.7, 0x9c9084)
    site.add('plain', 'cylinder', a, top + 0.9, -d * 0.2, 1.5, 1.4, 1.5, 0x26282f)
    site.add('plain', 'cylinder', a, top + 2.3, -d * 0.2, 0.6, 0.2, 0.6, 0x26282f)
  }
  if (kit.random() < 0.4) site.add('plain', 'pole', left * w * 0.4, top, d * 0.3, 0.07, 3.2, 0.07, 0x5c5560)
}

/** An air conditioner on the wall, with its drip pipe. */
export function airConditioner(site: Site, across: number, y: number, out: number) {
  site.add('plain', 'box', across, y, out + 0.24, 0.95, 0.62, 0.42, 0xe9e5dc)
  site.add('plain', 'cylinder', across - 0.16, y + 0.08, out + 0.44, 0.44, 0.46, 0.04, 0x6c6a70)
  site.add('plain', 'box', across + 0.6, y - 1.6, out + 0.05, 0.05, 2, 0.05, 0xd8d0c2)
}

export function balcony(site: Site, across: number, y: number, out: number, w: number, color: number, rail: number) {
  site.add('plain', 'box', across, y - 0.16, out + 0.6, w, 0.16, 1.2, color)
  site.add('plain', 'box', across, y + 0.86, out + 1.16, w, 0.08, 0.08, rail)
  site.add('plain', 'box', across, y + 0.45, out + 1.16, w, 0.05, 0.05, rail)
  for (const side of [-1, 1]) {
    site.add('plain', 'box', across + side * (w / 2 - 0.04), y + 0.86, out + 0.6, 0.08, 0.08, 1.2, rail)
  }
  for (let a = -w / 2 + 0.05; a <= w / 2; a += (w - 0.1) / 6) {
    site.add('plain', 'pole', across + a, y, out + 1.16, 0.06, 0.88, 0.06, rail)
  }
}
