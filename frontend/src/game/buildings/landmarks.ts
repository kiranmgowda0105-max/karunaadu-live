import * as THREE from 'three'
import type { SignText } from '../signs.ts'
import type { CityKit } from '../world/kit.ts'
import type { Point } from '../world/network.ts'
import type { Building } from '../world/patches.ts'
import type { AreaId } from '../world/plan.ts'
import { Site } from '../world/site.ts'
import { CHURCH_SIGN, TEMPLE_SIGN } from './names.ts'
import { board, steps } from './parts.ts'
import { middleOf, shell, siteOf } from './raise.ts'

const GRANITE = 0xe6d3b8
const GRANITE_DARK = 0xc7ae90
const GOLD = 0xf2b63c

/** The longest wall that faces a street, or the longest wall of all. */
function frontOf(kit: CityKit, { outline, street }: Building) {
  const list = (street.length ? street : outline.map((_, i) => i)).map((i) => siteOf(kit, outline, i))
  return list.reduce((best, site) => (site.width > best.width ? site : best))
}

/** Which way the long side of a building runs, and how long and deep it is. */
export function mainAxis(outline: Point[], towards: Point) {
  let best = { turn: 0, width: 0, depth: 0, x: 0, z: 0, area: Infinity }
  outline.forEach(([x1, z1], i) => {
    const [x2, z2] = outline[(i + 1) % outline.length]
    const a = Math.atan2(z2 - z1, x2 - x1)
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const across = outline.map(([x, z]) => x * c + z * s)
    const deep = outline.map(([x, z]) => -x * s + z * c)
    const [minA, maxA, minD, maxD] = [Math.min(...across), Math.max(...across), Math.min(...deep), Math.max(...deep)]
    const area = (maxA - minA) * (maxD - minD)
    if (area >= best.area) return
    const [ma, md] = [(minA + maxA) / 2, (minD + maxD) / 2]
    const wide = maxA - minA >= maxD - minD
    best = { area, x: ma * c - md * s, z: ma * s + md * c, turn: wide ? -a : -a + Math.PI / 2, width: Math.max(maxA - minA, maxD - minD), depth: Math.min(maxA - minA, maxD - minD) }
  })
  // Turn it so the front looks at the street.
  if ((towards[0] - best.x) * Math.sin(best.turn) + (towards[1] - best.z) * Math.cos(best.turn) < 0) best.turn += Math.PI
  return best
}

function dome(site: Site, across: number, y: number, out: number, size: number, color = GRANITE) {
  const { kit } = site
  site.add('plain', 'cylinder', across, y, out, size * 0.95, size * 0.35, size * 0.95, color)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const [x, z] = site.at(across + Math.cos(a) * size * 0.48, out + Math.sin(a) * size * 0.48)
    kit.add('plain', 'cylinder', x, y + 0.16, z, size * 0.09, size * 0.38, size * 0.09, GRANITE_DARK)
  }
  site.add('plain', 'cylinder', across, y + size * 0.35, out, size * 1.1, size * 0.06, size * 1.1, GRANITE_DARK)
  site.add('plain', 'dome', across, y + size * 0.41, out, size, size * 0.52, size, color)
  site.add('plain', 'cylinder', across, y + size * 0.9, out, size * 0.1, size * 0.14, size * 0.1, GOLD)
  site.add('plain', 'cone', across, y + size * 1.02, out, size * 0.09, size * 0.3, size * 0.09, GOLD)
}

/**
 * The seat of the state government, on its real outline. The grand steps, the tall pillars, the four
 * corner domes and the big middle dome are modelled by us. The state emblem is left out.
 */
export function vidhanaSoudha(kit: CityKit, building: Building) {
  const height = 15
  shell(kit, building.outline, height, 4, 'stone', GRANITE, GRANITE_DARK)
  const axis = mainAxis(building.outline, [150, 0])
  const site = new Site(kit, axis.x, axis.z, axis.turn, axis.width)
  const front = axis.depth / 2
  // Pillars along the whole front.
  for (let a = -axis.width / 2 + 3; a <= axis.width / 2 - 3; a += 4.2) {
    if (Math.abs(a) < 15) continue
    site.add('plain', 'cylinder', a, 1.5, front + 0.4, 0.9, height - 2.5, 0.9, GRANITE)
    site.add('plain', 'box', a, height - 1.2, front + 0.4, 1.4, 0.5, 1.4, GRANITE_DARK)
  }
  // Forty-odd wide steps on the real one. Ten here.
  for (let i = 0; i < 10; i++) site.add('plain', 'box', 0, 0, front + 13 - i * 0.7, 34, 0.28 * (i + 1), 8, i % 2 ? GRANITE : 0xdcc8ab)
  site.wall(0, front + 6.5, 34, 15, 3)
  for (let i = 0; i < 12; i++) site.add('plain', 'cylinder', -14.3 + i * 2.6, 2.8, front + 8, 1.25, 13, 1.25, GRANITE)
  site.add('glow', 'box', 0, 2.8, front + 0.3, 7, 8, 0.3, 0xd9944a)
  site.add('plain', 'box', 0, 15.8, front + 4.5, 33, 1.6, 9.5, GRANITE_DARK)
  site.add('plain', 'box', 0, 17.4, front + 2, 30, 3.4, 14, GRANITE)
  const text = { kannada: 'ವಿಧಾನ ಸೌಧ', english: 'Vidhana Soudha', paint: '#c7ae90', ink: '#5a3420' }
  site.sign(text, 0, 19.1, front + 9.1, 14, 2.8)
  // The square tower that carries the big dome.
  site.add('plain', 'box', 0, 14, front - 10, 24, 8, 20, GRANITE)
  site.add('plain', 'box', 0, 22, front - 10, 25.4, 1, 21.4, GRANITE_DARK)
  site.add('plain', 'box', 0, 23, front - 10, 19, 3, 16, GRANITE)
  dome(site, 0, 26, front - 10, 16)
  for (const a of [-1, 1]) {
    for (const out of [front - 6, -front + 6]) dome(site, a * (axis.width / 2 - 7), height + 0.6, out, 7)
    dome(site, a * 21, height + 0.6, front - 6, 6)
  }
}

/** The High Court, called Attara Kacheri: a long brick-red building with white pillars. */
export function courtHouse(kit: CityKit, building: Building) {
  const red = 0xb0473a
  const white = 0xfaf0df
  shell(kit, building.outline, 10.5, 2, 'stone', red, white)
  const axis = mainAxis(building.outline, [100, -40])
  const site = new Site(kit, axis.x, axis.z, axis.turn, axis.width)
  building.outline.forEach((_, i) => {
    const side = siteOf(kit, building.outline, i)
    for (let a = -side.width / 2 + 1; a <= side.width / 2 - 0.9; a += 3.4) side.add('plain', 'cylinder', a, 0, 0.25, 0.6, 10, 0.6, white)
    side.add('plain', 'box', 0, 9.9, 0.2, side.width, 0.7, 0.8, white)
  })
  site.add('plain', 'box', 0, 10.5, 0, 22, 4, axis.depth * 0.5, red)
  site.add('plain', 'roof', 0, 14.5, 0, 24, 4.5, axis.depth * 0.55, 0x8f3a30)
  site.sign({ kannada: 'ಉಚ್ಚ ನ್ಯಾಯಾಲಯ', english: 'High Court', paint: '#faf0df', ink: '#7a2a20' }, 0, 12.6, axis.depth * 0.25 + 0.1, 11, 2.2)
}

/** A South Indian temple: a stepped, colourful gateway tower and a quiet shrine behind it. */
export function temple(kit: CityKit, building: Building) {
  shell(kit, building.outline, 4.4, 1, 'plain', 0xf6e3bd, 0xc8553d)
  // Red and white stripes, as on most temple walls here.
  building.outline.forEach((_, i) => {
    const wall = siteOf(kit, building.outline, i)
    const count = Math.max(1, Math.floor(wall.width / 1.1))
    for (let s = 0; s < count; s++) wall.add('plain', 'box', -wall.width / 2 + ((s + 0.5) * wall.width) / count, 0, 0.03, (wall.width / count) * 0.5, 2.1, 0.07, 0xb5473a)
    wall.add('plain', 'box', 0, 2.1, 0.04, wall.width, 0.16, 0.12, 0xfaf0df)
  })
  const site = frontOf(kit, building)
  const w = Math.min(6.5, Math.max(3.4, site.width * 0.6))
  const colors = [0xe8a33d, 0x4f9a94, 0xd9577a, 0x5f8fbf, 0xe2653a]
  let y = 0
  site.add('plain', 'box', 0, 0, -w * 0.18, w, 4.4, w * 0.7, 0xe9d3a4)
  site.add('plain', 'box', 0, 0, w * 0.18, w * 0.36, 3, 0.12, 0x5a3420)
  y = 4.4
  for (let i = 0; i < 5; i++) {
    const s = 1 - i * 0.15
    site.add('plain', 'box', 0, y, -w * 0.18, w * s, 1.15, w * 0.66 * s, colors[i])
    site.add('plain', 'box', 0, y + 1.15, -w * 0.18, w * s + 0.3, 0.2, w * 0.66 * s + 0.3, 0xfaf0df)
    // Little niches along each step, left plain on purpose.
    for (let n = -2; n <= 2; n++) site.add('plain', 'dome', n * w * s * 0.2, y + 0.25, w * (0.33 * s - 0.18) + 0.02, 0.5 * s, 0.7, 0.24, colors[(i + n + 5) % 5])
    y += 1.35
  }
  for (const a of [-0.13, 0, 0.13]) site.add('plain', 'cone', a * w, y, -w * 0.18, 0.3, 0.9, 0.3, GOLD)
  steps(site, 0, w * 0.6, 3)
  const text: SignText = { ...TEMPLE_SIGN, english: building.name || TEMPLE_SIGN.english }
  board(site, text, 0, 3.7, Math.min(4.6, w))
  for (const side of [-1, 1]) {
    // Banana stems at the door, and marigold strings.
    site.add('leaves', 'pole', side * w * 0.3, 0, 0.5, 0.16, 2.4, 0.16, 0x7fae5a)
    site.add('leaves', 'ball', side * w * 0.3, 2.2, 0.5, 1.1, 0.7, 0.5, 0x6b9a4d)
  }
  const [mx, mz] = middleOf(building.outline)
  kit.add('plain', 'dome', mx, 4.4, mz, 3, 2.4, 3, 0xf3dca0)
  kit.add('plain', 'cone', mx, 6.6, mz, 0.4, 1.1, 0.4, GOLD)
}

/** A white church with a bell tower. */
export function church(kit: CityKit, building: Building) {
  shell(kit, building.outline, 7, 1, 'stone', 0xf6efe0, 0xd9cdb8)
  const axis = mainAxis(building.outline, [frontOf(kit, building).x, frontOf(kit, building).z])
  // A tiled roof along the building.
  const site = new Site(kit, axis.x, axis.z, axis.turn, axis.width)
  site.add('plain', 'roof', 0, 7.2, 0, axis.width * 0.92, 4, axis.depth * 0.92, 0xb0553d)
  const front = frontOf(kit, building)
  front.add('plain', 'box', 0, 0, -0.6, 4, 13, 4, 0xfaf4e6)
  front.add('plain', 'box', 0, 13, -0.6, 4.5, 0.4, 4.5, 0xd9cdb8)
  front.add('plain', 'cone', 0, 13.4, -0.6, 4.4, 5, 4.4, 0xb0553d)
  front.add('plain', 'box', 0, 18.2, -0.6, 0.16, 1.8, 0.16, 0xfaf4e6)
  front.add('plain', 'box', 0, 19.1, -0.6, 1, 0.16, 0.16, 0xfaf4e6)
  front.add('glow', 'cylinder', 0, 8.6, 1.42, 1.5, 1.5, 0.1, 0xe0a860)
  front.add('plain', 'box', 0, 0, 1.44, 1.7, 2.9, 0.12, 0x6b4634)
  steps(front, 0, 3, 3)
  board(front, { ...CHURCH_SIGN, english: building.name || CHURCH_SIGN.english }, 0, 4, 3.8)
}

/** Stations. Majestic's is the long railway building; the others belong to the metro. */
export function stationHall(kit: CityKit, building: Building, area: AreaId) {
  const railway = building.name.length > 0
  const metro: SignText = { kannada: 'ಮೆಟ್ರೋ ನಿಲ್ದಾಣ', english: 'Metro Station', paint: '#5a2f72', ink: '#fff3dc' }
  const text: SignText = railway ? { kannada: 'ಬೆಂಗಳೂರು ರೈಲು ನಿಲ್ದಾಣ', english: 'Bengaluru Railway Station', paint: '#f1c23f', ink: '#20242c' } : metro
  shell(kit, building.outline, railway ? 8 : 6.4, 2, railway ? 'old' : 'office', railway ? 0xe9c08a : 0xd9d0dc, railway ? 0xb0553d : 0x7b4f8c)
  const sites = building.outline.map((_, i) => siteOf(kit, building.outline, i)).filter((site) => site.width > 12)
  for (const site of sites.sort((a, b) => b.width - a.width).slice(0, 4)) {
    site.add('plain', 'box', 0, 4.1, 0.9, site.width * 0.9, 0.24, 2, railway ? 0xb0553d : 0x7b4f8c)
    site.add('glow', 'box', 0, 4, 0.9, site.width * 0.8, 0.08, 0.3, 0xffe2ab)
    board(site, text, 0, 5.5, Math.min(10, site.width * 0.6), 1.7)
    for (let a = -site.width / 2 + 3; a < site.width / 2 - 2; a += 7) site.add('plain', 'box', a, 0, 0.1, 3.4, 3, 0.1, 0x4d3f55)
  }
  if (area !== 'majestic' || railway) return
  const [x, z] = middleOf(building.outline)
  if (building.outline.length > 14) clockTower(kit, x, z)
}

/** An invented clock tower on top of the big interchange, easy to find from far away. */
function clockTower(kit: CityKit, x: number, z: number) {
  kit.add('plain', 'box', x, 6, z, 5, 15, 5, 0xe9d3a4)
  kit.add('plain', 'box', x, 21, z, 6, 0.6, 6, 0xb0553d)
  kit.add('plain', 'box', x, 21.6, z, 4.6, 3.6, 4.6, 0xf6e3bd)
  for (const turn of [0, 1, 2, 3]) {
    const a = (turn * Math.PI) / 2
    kit.add('glow', 'box', x + Math.sin(a) * 2.32, 22.2, z + Math.cos(a) * 2.32, 2.4, 2.4, 0.06, 0xfff1cc, a)
    kit.add('plain', 'box', x + Math.sin(a) * 2.38, 23.35, z + Math.cos(a) * 2.38, 0.14, 1, 0.05, 0x2a2730, a)
    kit.add('plain', 'box', x + Math.sin(a) * 2.38 + Math.cos(a) * 0.35, 23.3, z + Math.cos(a) * 2.38 - Math.sin(a) * 0.35, 0.8, 0.14, 0.05, 0x2a2730, a)
  }
  kit.add('plain', 'roof', x, 25.2, z, 6, 3.4, 6, 0xb0553d)
}

/** The long curved shelters of the bus station: a roof on pillars, open below. */
export function busCanopy(kit: CityKit, outline: Point[]) {
  const height = 4.6
  const edge = new THREE.Color(0xc8402f)
  outline.forEach((from, i) => {
    const to = outline[(i + 1) % outline.length]
    kit.face('plain', from, to, height, height + 0.5, [1, 1], edge)
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    for (let t = 1.5; t < length - 1; t += 9) {
      const [x, z] = [from[0] + ((to[0] - from[0]) * t) / length, from[1] + ((to[1] - from[1]) * t) / length]
      // A little inside the edge.
      const [px, pz] = [x - ((to[1] - from[1]) / length) * 0.5, z + ((to[0] - from[0]) / length) * 0.5]
      kit.add('plain', 'cylinder', px, 0, pz, 0.3, height, 0.3, 0xe9dcc6)
      kit.post(px, pz, 0.18)
    }
  })
  kit.roof(outline, height + 0.5, new THREE.Color(0xf0e2c8))
  kit.roof(outline, height, new THREE.Color(0xd8c8ac))
}
