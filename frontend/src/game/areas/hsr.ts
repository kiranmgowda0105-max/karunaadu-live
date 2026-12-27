import { apartment } from '../buildings/apartment.ts'
import { flats } from '../buildings/flats.ts'
import { house } from '../buildings/house.ts'
import { areaBoard, bench, busStop, lamp } from '../street/furniture.ts'
import { teaStall } from '../street/teaStall.ts'
import { GREEN, palm, PINK, tree } from '../street/trees.ts'
import { fillBlock, lineStreet } from '../world/fillBlock.ts'
import type { CityKit } from '../world/kit.ts'
import { BLOCKS, KERB, type Side } from '../world/plan.ts'
import { toRoad, type AreaBuilder } from './area.ts'

const WALLS = [0xf4efe6, 0xdfe6e6, 0xe9dcc6, 0xc9d8dc, 0xf0e2d0]

/** A neat grid of apartments and houses beside a lake. */
export const buildHsr: AreaBuilder = (kit) => {
  const street = (x: number, z: number, side: Side, i: number) => (i % 2 ? tree(kit, x, z, 0.75, GREEN) : lamp(kit, x, z, ...toRoad(side)))
  for (const block of BLOCKS.filter((b) => b.area === 'hsr')) {
    if (block.key === '260,560') {
      lake(kit)
      for (const side of block.streets) lineStreet(block, side, { street, every: 12 })
      continue
    }
    fillBlock(kit, block, {
      next: () => (kit.random() < 0.55 ? apartment(WALLS) : kit.random() < 0.7 ? house(WALLS) : flats(WALLS)),
      street, every: 11, gap: 3,
    })
  }
  for (let i = 0; i < 30; i++) tree(kit, kit.between(140, 448), kit.between(709, 721), kit.between(1, 1.4))
  // Coconut palms along the open western edge
  for (let z = 380; z < 700; z += 14) palm(kit, 158 - (z % 3), z, 7.5)
  teaStall(kit, 300, 570.5, Math.PI)
  busStop(kit, 215, 480.4, 0)
  areaBoard(kit, 'hsr', 160.5, 457, Math.PI)
  areaBoard(kit, 'hsr', 340.5, 457, Math.PI)
}

function lake(kit: CityKit) {
  const [x, z] = [345, 630]
  // Rounded ends, straight sides. The same shape is used for the bank, the water and the collisions.
  const oval = (material: 'water' | 'paving' | 'grass' | 'plain', y: number, h: number, r: number, color: number) => {
    kit.add(material, 'box', x, y, z, 56, h, r * 2, color)
    for (const side of [-28, 28]) kit.add(material, 'cylinder', x + side, y, z, r * 2, h - 0.004, r * 2, color)
  }
  kit.add('grass', 'box', x, 0.02, z, 150, KERB, 120, 0x93b765)
  oval('paving', 0.04, KERB, 48, 0xdcc3a2)
  oval('plain', 0.03, 0.35, 43, 0xb9a48c)
  oval('water', 0.05, 0.36, 42.3, 0x2c6076)
  kit.wall(x, z, 56, 86, 0.6)
  for (const side of [-28, 28]) kit.post(x + side, z, 43)

  // Railing posts around the water
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2
    const px = x + Math.cos(a) * 43 + Math.sign(Math.cos(a)) * 28
    kit.add('plain', 'pole', px, KERB, z + Math.sin(a) * 43, 0.1, 1, 0.1, 0x4b4350)
  }
  // An island with a small pavilion, and lotus leaves
  kit.add('plain', 'cylinder', x + 8, 0.2, z - 6, 13, 0.6, 13, 0x8fa860)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    kit.add('plain', 'cylinder', x + 8 + Math.cos(a) * 3, 0.8, z - 6 + Math.sin(a) * 3, 0.3, 3, 0.3, 0xf4ead6)
  }
  kit.add('plain', 'cone', x + 8, 3.8, z - 6, 8.4, 2.6, 8.4, 0xb84f38)
  tree(kit, x + 12.6, z - 8, 0.8, PINK)
  for (let i = 0; i < 46; i++) {
    const [lx, lz] = [x + kit.between(-50, 50), z + kit.between(18, 36)]
    const s = kit.between(0.7, 1.5)
    kit.add('plain', 'cylinder', lx, 0.42, lz, s, 0.03, s, 0x5f9a5a)
    if (i % 4 === 0) kit.add('plain', 'ball', lx, 0.44, lz, 0.4, 0.34, 0.4, 0xf3a0bf)
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2
    const px = x + Math.cos(a) * 46 + Math.sign(Math.cos(a)) * 28
    if (i % 2) bench(kit, px, z + Math.sin(a) * 46, -a - Math.PI / 2)
    else palm(kit, px, z + Math.sin(a) * 52, 6.5)
  }
  kit.sign({ kannada: 'ಕೆರೆ', english: 'The Lake', paint: '#2d5f73', ink: '#fff3dc' }, 345, 2.3, 573.2, 4, 1.1, Math.PI)
  for (const px of [343.2, 346.8]) {
    kit.add('plain', 'pole', px, 0, 573.3, 0.16, 2.9, 0.16, 0x4b4350)
    kit.post(px, 573.3, 0.15)
  }
}
