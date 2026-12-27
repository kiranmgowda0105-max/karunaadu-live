import { cafe } from '../buildings/cafe.ts'
import { flats } from '../buildings/flats.ts'
import { house } from '../buildings/house.ts'
import { office } from '../buildings/office.ts'
import { areaBoard, bench, busStop, lamp } from '../street/furniture.ts'
import { teaStall } from '../street/teaStall.ts'
import { DEEP_GREEN, GREEN, PINK, tree } from '../street/trees.ts'
import { fillBlock, lineStreet } from '../world/fillBlock.ts'
import type { CityKit } from '../world/kit.ts'
import { BLOCKS, KERB, type Side } from '../world/plan.ts'
import { toRoad, type AreaBuilder } from './area.ts'

const WALLS = [0xf3e6cf, 0xcfd9b8, 0xe8c39e, 0xb7cfc4, 0xe3b7a0, 0xf0dfa8]

/** Quiet, tree-lined blocks with houses, cafes and small offices, around an old banyan. */
export const buildKoramangala: AreaBuilder = (kit) => {
  // Big trees close together: the branches almost meet over the road.
  const street = (x: number, z: number, side: Side, i: number) =>
    i % 3 === 1 ? lamp(kit, x, z, ...toRoad(side)) : tree(kit, x, z, 1.2, kit.random() < 0.15 ? PINK : DEEP_GREEN)

  for (const block of BLOCKS.filter((b) => b.area === 'koramangala')) {
    if (block.key === '260,250') {
      banyanSquare(kit)
      for (const side of block.streets) lineStreet(block, side, { street, every: 9 })
      continue
    }
    fillBlock(kit, block, {
      next: () => {
        const dice = kit.random()
        return dice < 0.4 ? house(WALLS) : dice < 0.62 ? cafe(WALLS) : dice < 0.8 ? office(WALLS) : flats(WALLS)
      },
      street, every: 9, gap: 2.2,
    })
    if (block.key === '0,160') playground(kit, 85, 245)
  }
  for (let i = 0; i < 26; i++) {
    tree(kit, kit.between(-40, -12), kit.between(214, 358), kit.between(1, 1.5))
    tree(kit, kit.between(12, 130), kit.between(342, 360), kit.between(1, 1.4))
  }
  teaStall(kit, 291, 320.2, 0)
  busStop(kit, 215, 320.4, 0)
  areaBoard(kit, 'koramangala', 160.5, 340.5, -Math.PI / 2)
  areaBoard(kit, 'koramangala', 160.5, 240, 0)
  areaBoard(kit, 'koramangala', 9.8, 212, 0)
}

function banyanSquare(kit: CityKit) {
  const [x, z] = [305, 290]
  kit.add('grass', 'box', x, 0.02, z, 66, KERB, 56, 0x8fb35f)
  kit.add('paving', 'box', x, 0.04, z, 66, KERB, 3.4, 0xd9bf9f)
  kit.add('paving', 'box', x, 0.05, z, 3.4, KERB, 56, 0xd9bf9f)
  kit.add('paving', 'cylinder', x, 0.06, z, 24, KERB, 24, 0xd9bf9f)
  // The stone seat that is built around old trees.
  kit.add('plain', 'cylinder', x, KERB, z, 9, 0.75, 9, 0xb9a48c)
  kit.add('plain', 'cylinder', x, KERB + 0.75, z, 9.4, 0.12, 9.4, 0xe0d0b8)
  kit.post(x, z, 4.7)
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2
    kit.stick('plain', [x + Math.cos(a) * 1.5, 0.8, z + Math.sin(a) * 1.5], [x + Math.cos(a) * 0.4, 6, z + Math.sin(a) * 0.4], 1.5, 0x6b4d3a)
    kit.stick('plain', [x, 5, z], [x + Math.cos(a) * 7, 9, z + Math.sin(a) * 7], 0.7, 0x6b4d3a)
    kit.add('leaves', 'ball', x + Math.cos(a) * 7, 7.2, z + Math.sin(a) * 7, 9.5, 6, 9.5, kit.pick(DEEP_GREEN), a)
    // Hanging roots
    for (const r of [4.4, 6.4, 8]) {
      const b = a + r
      kit.add('plain', 'pole', x + Math.cos(b) * r, r === 4.4 ? 0.9 : 3.4, z + Math.sin(b) * r, 0.14, r === 4.4 ? 7 : 5, 0.14, 0x7d5f49)
    }
  }
  kit.add('leaves', 'ball', x, 8.6, z, 13, 7, 13, DEEP_GREEN[1])
  const board = { kannada: 'ಆಲದ ಮರ', english: 'The Old Banyan', paint: '#5b4636', ink: '#f6e3bd' }
  kit.sign(board, x, 1.9, z + 13, 3.6, 1, 0)
  kit.add('plain', 'box', x, KERB, z + 12.9, 3.8, 1.1, 0.12, 0x5b4636)
  kit.post(x, z + 12.9, 0.5)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5
    bench(kit, x + Math.cos(a) * 9.6, z + Math.sin(a) * 9.6, Math.PI / 2 - a)
  }
  for (let i = 0; i < 22; i++) {
    const [tx, tz] = [kit.between(275, 335), kit.between(263, 317)]
    if (Math.hypot(tx - x, tz - z) < 17 || Math.abs(tx - x) < 4 || Math.abs(tz - z) < 4) continue
    tree(kit, tx, tz, kit.between(0.9, 1.3), GREEN)
  }
}

/** Open ground where people play cricket in the evening. */
function playground(kit: CityKit, x: number, z: number) {
  kit.add('grass', 'box', x, 0.02, z, 112, KERB, 112, 0xa9b368)
  kit.add('paving', 'box', x, 0.05, z, 3, KERB, 21, 0xd2b184)
  for (const end of [-9, 9]) {
    for (const s of [-0.16, 0, 0.16]) kit.add('plain', 'pole', x + s, KERB, z + end, 0.06, 0.75, 0.06, 0xf2c230)
  }
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2
    kit.add('plain', 'box', x + Math.cos(a) * 44, KERB, z + Math.sin(a) * 44, 0.5, 0.12, 0.5, 0xfff3dc)
  }
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2
    tree(kit, x + Math.cos(a) * 51, z + Math.sin(a) * 51, kit.between(1, 1.4), GREEN)
  }
}
