import * as THREE from 'three'
import type { SignText } from '../signs.ts'
import type { CityKit } from '../world/kit.ts'
import type { SurfaceName } from '../world/materials.ts'
import { roadGap, type Point } from '../world/network.ts'
import { inside, type Building, type Kind } from '../world/patches.ts'
import { FOOTPATH, KERB, type AreaId } from '../world/plan.ts'
import { Site } from '../world/site.ts'
import { APARTMENT_SIGNS, CAFE_SIGNS, HOTEL_SIGNS, MARKET_SIGN, OFFICE_SIGNS, SCHOOL_SIGN } from './names.ts'
import { airConditioner, awning, balcony, board, compound, door, flowerBox, LEVEL, outsideStairs, steps, windowShade } from './parts.ts'
import { shopFront, type Counter } from './shopFront.ts'
import { busCanopy, courtHouse, church, mainAxis, stationHall, temple, vidhanaSoudha } from './landmarks.ts'

/** Wall colours that belong to each area. */
const WALLS: Record<AreaId, number[]> = {
  centre: [0xf2d3a0, 0xe9c9a4, 0xf3e0bd, 0xd9b48f, 0xe8b59a],
  mgroad: [0xf3e6cd, 0xe5c49a, 0xd98f6a, 0xc9d2c0, 0xb5654a, 0xe9d9c0],
  indiranagar: [0xe07a5f, 0xf2cc8f, 0xf4e4cd, 0x7fb0a4, 0xd98f8f, 0xb58aa0, 0xf6e7c8],
  koramangala: [0xf2a65a, 0xf6cf8b, 0xe98a6b, 0x8fc1b5, 0xd9a5b3, 0xf3e0bd, 0xa9bf8a],
  hsr: [0xf4ead7, 0xd6e0d2, 0xe9c9a4, 0xb9cdd6, 0xf0b98d, 0xe6d6e0],
  majestic: [0xe8a06a, 0xf1c23f, 0xd9777a, 0x7fae9f, 0xf3dcb0, 0xc98a5a, 0x9fb3cc],
}
const TRIM = [0xf6ead2, 0xe9dcc6, 0xd8c2a4, 0xc98a6a]

const STYLE: Partial<Record<Kind, SurfaceName>> = {
  apartment: 'apartment', office: 'office', market: 'old', government: 'stone', school: 'old', station: 'old',
}

/** Turns one outline from the map into a building. Returns nothing: every part goes into the kit. */
export function raise(kit: CityKit, building: Building, area: AreaId, counters: Counter[]) {
  const { kind, outline, street, name } = building
  kit.cover(outline)
  if (kind === 'roof') return busCanopy(kit, outline)
  if (name === 'Vidhana Soudha') return vidhanaSoudha(kit, building)
  if (name.includes('High Court')) return courtHouse(kit, building)
  if (kind === 'hindu') return temple(kit, building)
  if (kind === 'christian') return church(kit, building)
  if (kind === 'station') return stationHall(kit, building, area)

  const wall = kit.pick(WALLS[area])
  const trim = kit.pick(TRIM)
  const style = STYLE[kind] ?? (kit.random() < 0.3 ? 'old' : 'flats')
  const top = building.levels * LEVEL
  shell(kit, outline, top, building.levels, style, wall, trim)
  const old = kind === 'house' && building.levels <= 2 && outline.length <= 6 && kit.random() < 0.5
  if (old) tiledRoof(kit, outline, top)
  else roofThings(kit, outline, top, trim)

  const sites = street.slice(0, 3).map((i) => siteOf(kit, outline, i))
  if (!sites.length) return
  const main = sites[0]
  if (kind === 'shops' || kind === 'market') {
    for (const site of sites.slice(0, 2)) {
      const bays = Math.max(1, Math.floor(site.width / 4.4))
      const w = site.width / bays
      if (w < 2.8) continue
      for (let i = 0; i < Math.min(bays, 7); i++) shopFront(site, -site.width / 2 + (i + 0.5) * w, w, counters)
    }
    if (kind === 'market') board(main, MARKET_SIGN, 0, LEVEL + 1.9, Math.min(7, main.width * 0.7))
    upstairs(main, building.levels, trim, 0.5)
  } else FRONT[kind]?.(main, building, trim, counters)

  // Homes and offices that stand back from the footpath get a compound wall.
  const room = roadGap(...main.at(0, 0)) - FOOTPATH - 0.3
  const ends = [-0.5, 0.5].map((side) => roadGap(...main.at(side * main.width, 0)) - FOOTPATH - 0.3)
  const out = Math.min(4, room, ...ends)
  if (out > 1.6 && ['house', 'apartment', 'school', 'government', 'office'].includes(kind) && main.width > 5) compound(main, out, wall, trim)
}

/** Walls in the real shape of the building, a low wall around the roof, and the floor of the roof. */
export function shell(kit: CityKit, outline: Point[], top: number, levels: number, style: SurfaceName, wall: number, trim: number) {
  const [paint, edge] = [new THREE.Color(wall), new THREE.Color(trim)]
  outline.forEach((from, i) => {
    const to = outline[(i + 1) % outline.length]
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    kit.face(style, from, to, 0, top, [Math.max(1, Math.round(length / 3.2)), levels], paint)
    kit.face('plain', from, to, top, top + 0.85, [1, 1], edge)
  })
  kit.roof(outline, top + 0.02, new THREE.Color(0xcdbca4))
  kit.block(outline, top)
}

export function middleOf(outline: Point[]): Point {
  const sum = outline.reduce(([x, z], p) => [x + p[0], z + p[1]] as Point, [0, 0] as Point)
  return [sum[0] / outline.length, sum[1] / outline.length]
}

/** The wall between corner i and the next one, ready to put things on. */
export function siteOf(kit: CityKit, outline: Point[], i: number) {
  const [[x1, z1], [x2, z2]] = [outline[i], outline[(i + 1) % outline.length]]
  const width = Math.hypot(x2 - x1, z2 - z1)
  return new Site(kit, (x1 + x2) / 2, (z1 + z2) / 2, Math.atan2((z2 - z1) / width, -(x2 - x1) / width), width, true)
}

/** What you see on almost every Bengaluru roof: a stair room, black water tanks and a solar heater. */
function roofThings(kit: CityKit, outline: Point[], top: number, trim: number) {
  const [x, z] = middleOf(outline)
  const [ax, az] = [outline[1][0] - outline[0][0], outline[1][1] - outline[0][1]]
  const turn = Math.atan2(-az, ax)
  const free = (r: number) => [0, 1, 2, 3].every((q) => inside([outline], x + Math.cos(turn + q * 1.57 + 0.78) * r, z + Math.sin(turn + q * 1.57 + 0.78) * r))
  if (!free(1.6)) return
  const put = (shape: 'box' | 'cylinder', across: number, up: number, w: number, h: number, d: number, color: number) =>
    kit.add('plain', shape, x + Math.cos(turn) * across, top + up, z - Math.sin(turn) * across, w, h, d, color, turn)
  if (free(3.6)) {
    put('box', -1.4, 0, 2.6, 2.4, 2.8, trim)
    put('box', -1.4, 2.4, 3, 0.16, 3.2, 0xb9ab98)
    put('box', 1.6, 0.1, 1.5, 0.6, 1.5, 0x9c9084)
  }
  const at = free(3.6) ? 1.6 : 0
  const tank = kit.random() < 0.7 ? 0x26282f : 0xe9e5dc
  put('cylinder', at, 0.7, 1.3, 1.25, 1.3, tank)
  put('cylinder', at, 1.95, 0.5, 0.16, 0.5, tank)
}

/** The red Mangaluru tiles of old Bengaluru homes. */
function tiledRoof(kit: CityKit, outline: Point[], top: number) {
  const { x, z, turn, width, depth } = mainAxis(outline, middleOf(outline))
  for (const [up, size, color] of [[0.8, 1.06, 0xffffff], [1.5, 0.76, 0xffffff], [2.2, 0.42, 0xffffff]]) {
    kit.add('tiles', 'roof', x, top + up - 0.7, z, width * size, 1.5, depth * size, color, turn)
  }
}

/** Balconies, window shades and air conditioners above the ground floor. */
function upstairs(site: Site, levels: number, trim: number, amount: number) {
  const { kit } = site
  const cells = Math.max(1, Math.round(site.width / 3.2))
  const w = site.width / cells
  const rail = kit.pick([0x565a5c, 0x7a4a34, 0xe9dcc6])
  for (let level = 1; level < Math.min(levels, 5); level++) {
    for (let i = 0; i < Math.min(cells, 8); i++) {
      const across = -site.width / 2 + (i + 0.5) * w
      const dice = kit.random()
      if (dice < amount * 0.5) balcony(site, across, level * LEVEL + 0.1, w * 0.86, trim, rail, dice < amount * 0.2)
      else if (dice < amount * 0.85) windowShade(site, across, level * LEVEL + 2.45, w * 0.7, trim)
      else if (dice < amount * 1.05) airConditioner(site, across + w * 0.3, level * LEVEL + 0.4)
    }
  }
}

type Front = (site: Site, building: Building, trim: number, counters: Counter[]) => void
const pickSign = (site: Site, list: SignText[]) => site.kit.pick(list)

const FRONT: Partial<Record<Kind, Front>> = {
  house(site, { levels }, trim) {
    const { kit } = site
    const side = kit.random() < 0.5 ? -1 : 1
    door(site, side * site.width * 0.22, kit.pick([0x7a3b2e, 0x2f5f5a, 0x4a3a6a, 0x8a5a3c]))
    windowShade(site, side * site.width * 0.22, 2.6, 2.2, trim)
    if (site.width > 6) flowerBox(site, -side * site.width * 0.2, Math.min(3, site.width * 0.3))
    if (levels > 1 && site.width > 9 && kit.random() < 0.4) outsideStairs(site, -side * site.width * 0.25 - 2, trim)
    upstairs(site, levels, trim, 0.7)
  },
  apartment(site, { levels }, trim) {
    const { kit } = site
    steps(site, 0, 3.4, 3)
    site.add('plain', 'box', 0, 0, 0.05, 3, 2.7, 0.1, 0x5a4a44)
    site.add('glow', 'box', 0, 2.3, 0.14, 2.2, 0.2, 0.06, 0xffe0a0)
    site.add('plain', 'box', 0, 2.9, 0.9, 4, 0.2, 1.8, trim)
    if (site.width > 8) {
      board(site, pickSign(site, APARTMENT_SIGNS), 0, 3.75, 3.6, 0.8)
      for (const a of [-1, 1]) flowerBox(site, a * site.width * 0.32, Math.min(4, site.width * 0.2))
    }
    // Balconies in tidy columns.
    const columns = Math.min(4, Math.max(1, Math.floor(site.width / 6.4)))
    const rail = kit.pick([0x565a5c, 0x6f8f8a, 0xe9dcc6])
    for (let c = 0; c < columns; c++) for (let level = 1; level < Math.min(levels, 7); level++) balcony(site, -site.width / 2 + ((c + 0.5) * site.width) / columns, level * LEVEL + 0.1, 3, trim, rail, (c + level) % 3 === 0)
  },
  office(site, { levels }, trim) {
    const w = Math.min(site.width * 0.6, 12)
    site.add('glass', 'box', 0, 0, 0.12, w, 3, 0.16, 0x9fc4d0)
    for (let a = -w / 2; a <= w / 2 + 0.01; a += w / 5) site.add('plain', 'box', a, 0, 0.24, 0.1, 3, 0.08, 0x3b4048)
    site.add('plain', 'box', 0, 3.1, 1, w + 1, 0.24, 2, trim)
    for (const side of [-1, 1]) site.add('plain', 'cylinder', side * (w / 2 + 0.1), 0, 1.7, 0.3, 3.1, 0.3, 0xd0ccc4)
    if (site.width > 7) board(site, pickSign(site, OFFICE_SIGNS), 0, levels * LEVEL - 1.1, Math.min(8, site.width * 0.6))
    // Upright fins and a glass corner make it look new.
    const cells = Math.round(site.width / 3.2)
    for (let i = 0; i <= Math.min(cells, 12); i++) site.add('plain', 'box', -site.width / 2 + (i * site.width) / Math.max(1, cells), 3.3, 0.14, 0.22, (levels - 1) * LEVEL - 0.3, 0.28, trim)
  },
  hotel(site, { levels }, trim) {
    const text = pickSign(site, HOTEL_SIGNS)
    awning(site, 0, 2.9, Math.min(4.5, site.width * 0.6), Number.parseInt(text.paint.slice(1), 16))
    site.add('glass', 'box', 0, 0, 0.1, 2.6, 2.6, 0.12, 0xd9b98a)
    steps(site, 0, 3, 2, 0xb5533f)
    board(site, text, 0, 4, Math.min(6.4, site.width * 0.8))
    if (site.width > 6 && levels > 3) site.sideSign(text, site.width / 2 - 0.4, LEVEL * 2.4, 1, 1.7, 0.75)
    upstairs(site, levels, trim, 0.9)
  },
  cafe(site, { levels }, trim, counters) {
    const { kit } = site
    const w = site.width
    site.add('glass', 'box', 0, 0.5, 0.08, w * 0.86, 2.2, 0.1, 0xe0b878)
    for (let a = -0.43; a <= 0.44; a += 0.1433) site.add('plain', 'box', a * w, 0, 0.14, 0.09, 2.8, 0.09, 0x3b2a24)
    board(site, pickSign(site, CAFE_SIGNS), 0, 3.45, Math.min(5.4, w * 0.8))
    // String lights, tables and umbrellas outside.
    const bulbs = Math.min(9, Math.floor(w))
    const bulb = (i: number): [number, number, number] => {
      const [bx, bz] = site.at(-w * 0.45 + (i * w * 0.9) / (bulbs - 1), 1.3)
      return [bx, KERB + 3 - Math.sin((i / (bulbs - 1)) * Math.PI) * 0.3, bz]
    }
    for (const side of [-1, 1]) site.add('plain', 'pole', side * w * 0.45, 0, 1.3, 0.08, 3.05, 0.08, 0x3b2a24)
    for (let i = 0; i < bulbs; i++) {
      const [bx, by, bz] = bulb(i)
      kit.add('glow', 'ball', bx, by - 0.1, bz, 0.12, 0.12, 0.12, 0xffd58a)
      if (i) kit.stick('plain', bulb(i - 1), bulb(i), 0.03, 0x3b2a24)
    }
    for (const a of w > 7 ? [-0.28, 0.28] : [0.25]) {
      site.add('plain', 'pole', a * w, 0, 1.25, 0.07, 0.72, 0.07, 0x565a5c)
      site.add('plain', 'cylinder', a * w, 0.72, 1.25, 0.75, 0.05, 0.75, 0x9a6b4a)
      for (const s of [-0.6, 0.6]) site.add('plain', 'cylinder', a * w + s, 0, 1.25, 0.34, 0.45, 0.34, kit.pick([0xc8402f, 0x2f7d8a, 0xe8a33d]))
    }
    const [x, z] = site.at(0, 0.7)
    counters.push({ x, z, turn: site.turn, trade: 'tea' })
    upstairs(site, levels, trim, 0.8)
  },
  school(site, { levels }, trim) {
    steps(site, 0, 4, 3)
    site.add('plain', 'box', 0, 0, 0.06, 3, 2.6, 0.12, 0x5a4a44)
    if (site.width > 6) board(site, SCHOOL_SIGN, 0, 3.7, 4.4)
    for (let a = -site.width / 2 + 1.5; a < site.width / 2 - 1 && a < 40; a += 4) flowerBox(site, a, 2)
    upstairs(site, levels, trim, 0.4)
  },
  government(site, { levels }, trim) {
    const columns = Math.min(8, Math.floor(site.width / 3.2))
    for (let i = 0; i <= columns; i++) site.add('plain', 'cylinder', -site.width / 2 + (i * site.width) / Math.max(1, columns), 0, 0.35, 0.55, levels * LEVEL, 0.55, trim)
    steps(site, 0, Math.min(6, site.width * 0.5), 4)
  },
}
