import { flats } from '../buildings/flats.ts'
import { house } from '../buildings/house.ts'
import { shop } from '../buildings/shop.ts'
import { areaBoard, bench, busStop, lamp } from '../street/furniture.ts'
import { teaStall } from '../street/teaStall.ts'
import { GREEN, palm, PINK, tree } from '../street/trees.ts'
import { fillBlock, lineStreet } from '../world/fillBlock.ts'
import type { CityKit } from '../world/kit.ts'
import { BLOCKS, KERB } from '../world/plan.ts'
import { toRoad, type AreaBuilder } from './area.ts'

const WALLS = [0xf2a65a, 0xf6cf8b, 0xe98a6b, 0x8fc1b5, 0xd9a5b3, 0xf3e0bd]
const GRANITE = 0xe6d3b8
const GRANITE_DARK = 0xc7ae90
const GOLD = 0xf2b63c
const LIGHT = 0xffd58a

/** The landmark, a large park and the old shopping street. */
export const buildCentre: AreaBuilder = (kit) => {
  for (const block of BLOCKS.filter((b) => b.area === 'centre')) {
    const street = (x: number, z: number, side: Parameters<typeof toRoad>[0], i: number) =>
      i % 2 ? tree(kit, x, z, 0.72, PINK) : lamp(kit, x, z, ...toRoad(side))
    if (block.key === '-80,0') {
      park(kit)
      for (const side of block.streets) lineStreet(block, side, { street, every: 11 })
      continue
    }
    fillBlock(kit, block, {
      next: () => (kit.random() < 0.5 ? shop(WALLS) : kit.random() < 0.6 ? flats(WALLS, true) : house(WALLS)),
      street, every: 10, gap: 1.6,
    })
  }
  landmark(kit)
  busStop(kit, 9.4, 124, -Math.PI / 2)
  teaStall(kit, -9.9, 101, Math.PI / 2)
  teaStall(kit, 30, 10, Math.PI)
  areaBoard(kit, 'centre', -95, 9.5, Math.PI / 2)
  areaBoard(kit, 'centre', 10, 171, 0)
  welcomeArch(kit)
}

function park(kit: CityKit) {
  const [cx, cz] = [-40, 40]
  kit.add('grass', 'box', cx, 0.02, cz, 58, KERB, 58, 0x9cbf68)
  kit.add('paving', 'box', cx, 0.04, cz, 3.4, KERB, 58, 0xe6c9a0)
  kit.add('paving', 'box', cx, 0.05, cz, 58, KERB, 3.4, 0xe6c9a0)
  kit.add('water', 'cylinder', -57, 0.06, 56, 20, KERB, 20, 0x2c6076)
  kit.add('plain', 'cylinder', -57, 0, 56, 21.4, KERB + 0.04, 21.4, 0xc7ae90)
  kit.post(-57, 56, 10.6)
  // A bandstand in the middle.
  kit.add('plain', 'cylinder', cx, KERB, cz, 13, 0.3, 13, GRANITE)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    kit.add('plain', 'cylinder', cx + Math.cos(a) * 4.6, 0.4, cz + Math.sin(a) * 4.6, 0.36, 3.6, 0.36, 0xfff3dc)
  }
  kit.add('plain', 'cylinder', cx, 4, cz, 11, 0.35, 11, 0xfff3dc)
  kit.add('plain', 'cone', cx, 4.35, cz, 11, 3, 11, 0xc4553b)
  kit.post(cx, cz, 5.4)

  for (let i = 0; i < 34; i++) {
    const x = kit.between(-67, -13)
    const z = kit.between(13, 67)
    const onPath = Math.abs(x - cx) < 4 || Math.abs(z - cz) < 4
    if (onPath || Math.hypot(x + 57, z - 56) < 14 || Math.hypot(x - cx, z - cz) < 10) continue
    tree(kit, x, z, kit.between(0.9, 1.5), kit.random() < 0.35 ? PINK : GREEN)
  }
  for (const [x, z, turn] of [[-36, 25, -Math.PI / 2], [-44, 58, Math.PI / 2], [-25, 36.6, 0], [-60, 43.6, Math.PI]] as const) bench(kit, x, z, turn)
  const text = { kannada: 'ಉದ್ಯಾನ', english: 'Park', paint: '#2f6b45', ink: '#fff3dc' }
  kit.sign(text, -11.6, 2.5, 46, 5, 1.4, Math.PI / 2)
  for (const z of [43.8, 48.2]) {
    kit.add('plain', 'pole', -11.8, 0, z, 0.24, 3.2, 0.24, 0x5b4636)
    kit.post(-11.8, z, 0.2)
  }
}

/** Our own building, inspired by Bengaluru's granite assembly hall. No official emblem is used. */
function landmark(kit: CityKit) {
  const z = -46
  const add = (shape: 'box' | 'cylinder', x: number, y: number, pz: number, w: number, h: number, d: number, c: number) => kit.add('plain', shape, x, y, pz, w, h, d, c)
  kit.add('grass', 'box', 0, 0, -38, 150, 0.1, 58, 0x9cbf68)
  kit.add('paving', 'box', 0, 0, -17, 22, 0.16, 20, 0xe6c9a0)
  add('box', 0, 0, z, 92, 2, 27, GRANITE_DARK)
  add('box', 0, 2, z, 88, 11, 22, GRANITE)
  add('box', 0, 7.2, z, 89, 0.6, 23, GRANITE_DARK)
  add('box', 0, 13, z, 91, 0.9, 25, GRANITE_DARK)
  add('box', 0, 13.9, z, 90, 0.8, 23.4, GRANITE)
  kit.wall(0, z, 92, 27, 16)
  for (let x = -42; x <= 42; x += 4) {
    if (Math.abs(x) < 14) continue
    add('cylinder', x, 2, z + 11.9, 0.9, 11, 0.9, GRANITE)
    add('box', x, 12.4, z + 11.9, 1.4, 0.5, 1.4, GRANITE_DARK)
    for (const y of [3.2, 8.6]) {
      add('box', x + 2, y - 0.2, z + 11.02, 2.1, 3.3, 0.2, GRANITE_DARK)
      kit.add('glow', 'box', x + 2, y, z + 11.1, 1.5, 2.6, 0.16, 0xd9944a)
      add('box', x + 2, y, z + 11.2, 0.09, 2.6, 0.08, 0x5c4638)
    }
  }
  // Front porch: wide steps, tall pillars and a heavy top.
  for (let i = 0; i < 8; i++) add('box', 0, 0, z + 21 - i * 0.6, 26, 0.25 * (i + 1), 10, GRANITE)
  kit.wall(0, z + 18, 26, 14, 16)
  for (let x = -11.5; x <= 11.6; x += 23 / 7) add('cylinder', x, 2, z + 16.5, 1.2, 12, 1.2, GRANITE)
  kit.add('glow', 'box', 0, 2, z + 11.1, 5, 7, 0.3, 0xd9944a)
  add('box', 0, 14, z + 14, 27, 1.5, 9, GRANITE_DARK)
  add('box', 0, 15.5, z + 4, 24, 3.4, 22, GRANITE)
  add('box', 0, 18.9, z + 2, 17, 2.4, 16, GRANITE_DARK)
  dome(kit, 0, 21.3, z + 2, 12)
  for (const x of [-41, 41]) for (const dz of [-8, 8]) dome(kit, x, 14.6, z + dz, 5)
  for (const x of [-20, 20]) dome(kit, x, 14.6, z + 6, 6)
  kit.sign({ kannada: 'ಕರುನಾಡು ಸೌಧ', english: 'Karunaadu Soudha', paint: '#c7ae90', ink: '#5a3420' }, 0, 17.2, z + 15.1, 13, 2.6, 0)
  for (const x of [-58, -36, -24, 24, 36, 58]) palm(kit, x, -15)
  for (const x of [-66, 66]) for (const tz of [-30, -46, -60]) tree(kit, x, tz, 1.4)
  for (const x of [-13, 13]) for (const lz of [-10.5, -20]) lamp(kit, x, lz, x < 0 ? 1 : -1, 0)
}

function dome(kit: CityKit, x: number, y: number, z: number, size: number) {
  kit.add('plain', 'cylinder', x, y, z, size * 0.95, size * 0.35, size * 0.95, GRANITE)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    kit.add('plain', 'cylinder', x + Math.cos(a) * size * 0.48, y, z + Math.sin(a) * size * 0.48, size * 0.09, size * 0.38, size * 0.09, GRANITE_DARK)
  }
  kit.add('plain', 'cylinder', x, y + size * 0.35, z, size * 1.1, size * 0.06, size * 1.1, GRANITE_DARK)
  kit.add('plain', 'dome', x, y + size * 0.41, z, size, size * 0.52, size, GRANITE)
  kit.add('plain', 'cylinder', x, y + size * 0.9, z, size * 0.1, size * 0.14, size * 0.1, GOLD)
  kit.add('plain', 'cone', x, y + size * 1.02, z, size * 0.09, size * 0.3, size * 0.09, GOLD)
}

/** Over the road that leads south, so you pass under it. */
function welcomeArch(kit: CityKit) {
  const z = 178
  for (const x of [-8.4, 8.4]) {
    kit.add('plain', 'box', x, 0, z, 1.5, 8.6, 1.5, 0xc8402f)
    kit.add('plain', 'box', x, 8.6, z, 1.9, 0.5, 1.9, GOLD)
    kit.wall(x, z, 1.5, 1.5)
    kit.add('glow', 'ball', x, 9.1, z, 0.7, 0.7, 0.7, LIGHT)
  }
  kit.add('plain', 'box', 0, 5.7, z, 15.6, 3, 0.7, 0x8c1f1f)
  const text = { kannada: 'ಬೆಂಗಳೂರಿಗೆ ಸ್ವಾಗತ', english: 'Welcome to Bengaluru', paint: '#f4c23f', ink: '#8c1f1f' }
  kit.sign(text, 0, 7.2, z + 0.37, 14.6, 2.7, 0)
  kit.sign(text, 0, 7.2, z - 0.37, 14.6, 2.7, Math.PI)
}
