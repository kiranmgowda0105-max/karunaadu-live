import { hotel } from '../buildings/hotel.ts'
import { oldBuilding } from '../buildings/oldBuilding.ts'
import { shop } from '../buildings/shop.ts'
import { areaBoard, lamp } from '../street/furniture.ts'
import { teaStall } from '../street/teaStall.ts'
import { GREEN, tree } from '../street/trees.ts'
import { fillBlock, lineStreet } from '../world/fillBlock.ts'
import type { CityKit } from '../world/kit.ts'
import { BLOCKS, KERB, type Side } from '../world/plan.ts'
import { toRoad, type AreaBuilder } from './area.ts'

const WALLS = [0xd98c6a, 0xe3b04b, 0x8fae9b, 0xc97b84, 0xb7a3c9, 0xd9c29a, 0x7fa3b5]

/** Dense old shops and hotels packed around the bus stand. */
export const buildMajestic: AreaBuilder = (kit) => {
  const street = (x: number, z: number, side: Side, i: number) => (i % 3 === 2 ? tree(kit, x, z, 0.7, GREEN) : i % 3 === 0 ? lamp(kit, x, z, ...toRoad(side)) : undefined)
  for (const block of BLOCKS.filter((b) => b.area === 'majestic')) {
    if (block.key === '-330,0') {
      busStand(kit)
      for (const side of ['west', 'east'] as const) lineStreet(block, side, { street, every: 12 })
      continue
    }
    fillBlock(kit, block, {
      next: () => {
        const dice = kit.random()
        return dice < 0.62 ? oldBuilding(WALLS) : dice < 0.8 ? shop(WALLS) : hotel(WALLS)
      },
      street, every: 9, gap: 0.3,
    })
  }
  teaStall(kit, -312, 69, 0)
  teaStall(kit, -200, 90, Math.PI)
  areaBoard(kit, 'majestic', -132, 89.6, Math.PI / 2)
  areaBoard(kit, 'majestic', -132, 9.6, Math.PI / 2)
}

function busStand(kit: CityKit) {
  const [x, z] = [-290, 40]
  kit.add('road', 'box', x, 0.02, z, 62, KERB, 58, 0xffffff)
  // Three long platforms with curved-looking roofs
  for (const dz of [-18, 0, 18]) {
    kit.add('paving', 'box', x - 4, 0.02, z + dz, 44, 0.34, 4, 0xe3cfae)
    for (let a = -20; a <= 20; a += 8) {
      kit.add('plain', 'cylinder', x - 4 + a, 0.3, z + dz, 0.4, 4.4, 0.4, 0xf1e6cf)
      kit.post(x - 4 + a, z + dz, 0.3)
      for (const side of [-1, 1]) kit.stick('plain', [x - 4 + a, 4.2, z + dz], [x - 4 + a, 5.4, z + dz + side * 3], 0.2, 0xf1e6cf)
    }
    for (const side of [-1, 1]) kit.add('plain', 'box', x - 4, 5.2, z + dz + side * 2.3, 46, 0.25, 3.2, 0xc8583f)
    kit.add('plain', 'box', x - 4, 4.9, z + dz, 46, 0.3, 1.8, 0xf1e6cf)
    kit.add('glow', 'box', x - 4, 4.8, z + dz, 40, 0.08, 0.3, 0xffe2ab)
  }
  // Buses waiting between the platforms
  for (const [bx, dz, color] of [[-306, -9, 0x2a69a5], [-289, -9, 0xb5432f], [-300, 9, 0x3f8f5a], [-283, 9, 0x2a69a5]]) waitingBus(kit, bx, z + dz, color)

  // The clock tower
  const [tx, tz] = [-263, 14]
  kit.add('plain', 'box', tx, 0, tz, 7, 1, 7, 0xc7ae90)
  kit.add('old', 'box', tx, 1, tz, 5, 18.6, 5, 0xe8cfa0)
  for (const y of [7, 13, 19.6]) kit.add('plain', 'box', tx, y, tz, 5.7, 0.4, 5.7, 0xc8583f)
  kit.add('plain', 'box', tx, 20, tz, 5.2, 4.6, 5.2, 0xe8cfa0)
  for (const [dx, dz2, w, d] of [[0, 2.64, 3.4, 0.1], [0, -2.64, 3.4, 0.1], [2.64, 0, 0.1, 3.4], [-2.64, 0, 0.1, 3.4]]) {
    kit.add('glow', 'box', tx + dx, 20.6, tz + dz2, w, 3.4, d, 0xf6dfae)
    const [ox, oz] = [Math.sign(dx) * 0.08, Math.sign(dz2) * 0.08]
    kit.add('plain', 'box', tx + dx + ox, 22.2, tz + dz2 + oz, 0.18, 1.4, 0.18, 0x3a2b30)
    kit.stick('plain', [tx + dx + ox, 22.3, tz + dz2 + oz], [tx + dx + ox + (w > 1 ? 0.8 : 0), 22, tz + dz2 + oz + (d > 1 ? 0.8 : 0)], 0.18, 0x3a2b30)
  }
  kit.add('plain', 'roof', tx, 24.6, tz, 6.4, 4, 6.4, 0xb84f38)
  kit.add('plain', 'cone', tx, 28.4, tz, 0.4, 1.6, 0.4, 0xf2b63c)
  kit.wall(tx, tz, 7, 7)

  // Entrance board across the south side
  const text = { kannada: 'ಕೇಂದ್ರ ಬಸ್ ನಿಲ್ದಾಣ', english: 'Central Bus Stand', paint: '#c8402f', ink: '#fff3dc' }
  for (const px of [-303, -277]) {
    kit.add('plain', 'box', px, 0, 71, 1.1, 7.4, 1.1, 0xf1e6cf)
    kit.wall(px, 71, 1.1, 1.1)
  }
  kit.add('plain', 'box', -290, 5.2, 71, 26, 2.6, 0.5, 0x8c2a1f)
  kit.sign(text, -290, 6.5, 71.28, 12, 2.3, 0)
  kit.sign(text, -290, 6.5, 70.72, 12, 2.3, Math.PI)
}

/** A parked bus made from a few boxes. It never moves. */
function waitingBus(kit: CityKit, x: number, z: number, color: number) {
  kit.add('plain', 'box', x, 0.65, z, 9.4, 1.2, 2.5, color)
  kit.add('glass', 'box', x, 1.85, z, 9.2, 1, 2.42, 0x4d5a68)
  kit.add('plain', 'box', x, 2.85, z, 9.4, 0.4, 2.5, 0xf1e6cf)
  for (let a = -4.6; a <= 4.7; a += 1.53) kit.add('plain', 'box', x + a, 1.85, z, 0.12, 1, 2.5, color)
  for (const a of [-3, 3]) for (const side of [-1.1, 1.1]) kit.add('plain', 'ball', x + a, 0.18, z + side, 0.96, 0.96, 0.4, 0x2a2730)
  kit.wall(x, z, 9.4, 2.5, 3.3)
}
