import { cafe } from '../buildings/cafe.ts'
import { flats } from '../buildings/flats.ts'
import { office } from '../buildings/office.ts'
import { shop } from '../buildings/shop.ts'
import { areaBoard, busStop, lamp } from '../street/furniture.ts'
import { teaStall } from '../street/teaStall.ts'
import { FLAME, GREEN, PINK, tree } from '../street/trees.ts'
import { fillBlock } from '../world/fillBlock.ts'
import type { CityKit } from '../world/kit.ts'
import { BLOCKS, ROADS } from '../world/plan.ts'
import { toRoad, type AreaBuilder } from './area.ts'

const WALLS = [0xe07a5f, 0xf2cc8f, 0xf4e4cd, 0x3d8b83, 0xd98f8f, 0x9a6a86]
const CONCRETE = 0xc9bfb4
const DECK = 8.6

/** Busy main road, cafes and shops, with the metro line overhead. */
export const buildIndiranagar: AreaBuilder = (kit) => {
  for (const block of BLOCKS.filter((b) => b.area === 'indiranagar')) {
    fillBlock(kit, block, {
      next: () => {
        const dice = kit.random()
        return dice < 0.36 ? cafe(WALLS) : dice < 0.6 ? shop(WALLS) : dice < 0.88 ? flats(WALLS, true) : office(WALLS)
      },
      street: (x, z, side, i) => (i % 2 ? tree(kit, x, z, 0.8, kit.pick([PINK, GREEN, FLAME])) : lamp(kit, x, z, ...toRoad(side))),
      every: 11, gap: 1.4,
    })
  }
  teaStall(kit, 240, 89.8, 0)
  teaStall(kit, 180, 122, -Math.PI / 2)
  metro(kit)
  busStop(kit, 220, 89.6, Math.PI)
  areaBoard(kit, 'indiranagar', 128, 70.5, -Math.PI / 2)
  areaBoard(kit, 'indiranagar', 160.5, 170, 0)
}

/** A raised line along the main road. Its pillars stand in the middle, so traffic passes on both sides. */
function metro(kit: CityKit) {
  const z = 80
  const [from, to] = [118, 452]
  const crossings = ROADS.filter((r) => r.axis === 'x').map((r) => r.at)
  for (let x = from + 4; x < to; x += 15) {
    if (crossings.some((c) => Math.abs(c - x) < 11) || (x > 279 && x < 331)) continue
    kit.add('plain', 'cylinder', x, 0, z, 1.3, DECK - 1.4, 1.3, CONCRETE)
    kit.add('plain', 'box', x, 0, z, 2, 0.7, 1.5, 0xe2c23f)
    kit.add('plain', 'box', x, DECK - 1.5, z, 1.6, 0.7, 6.6, CONCRETE)
    kit.post(x, z, 0.95)
  }
  for (let x = from; x < to; x += 20) {
    const middle = x + 10
    kit.add('plain', 'box', middle, DECK - 0.8, z, 19.9, 0.8, 7.6, CONCRETE)
    for (const side of [-1, 1]) {
      kit.add('plain', 'box', middle, DECK, z + side * 3.7, 19.9, 1, 0.2, 0xddd4c8)
      for (const rail of [-0.7, 0.7]) kit.add('plain', 'box', middle, DECK, z + side * 1.75 + rail, 20, 0.14, 0.1, 0x6e6a70)
    }
  }
  // The station, on tall legs over the footpaths.
  const cx = 305
  for (let x = cx - 22; x <= cx + 22; x += 11) {
    for (const side of [-1, 1]) {
      kit.add('plain', 'box', x, 0, z + side * 8.6, 1, DECK - 0.8, 1, CONCRETE)
      kit.wall(x, z + side * 8.6, 1, 1, DECK)
    }
    kit.add('plain', 'box', x, DECK - 1.5, z, 0.9, 0.7, 18, CONCRETE)
  }
  for (const side of [-1, 1]) {
    kit.add('plain', 'box', cx, DECK - 0.8, z + side * 6.4, 48, 1.9, 5.2, 0xe5dccf)
    kit.add('plain', 'box', cx, DECK + 1.1, z + side * 4, 48, 0.03, 0.4, 0xf2c230)
    kit.add('office', 'box', cx, DECK + 1.1, z + side * 9, 48, 3.1, 0.3, 0xa9c4cf)
    for (let x = cx - 22; x <= cx + 22; x += 11) kit.add('plain', 'box', x, DECK + 1.1, z + side * 6.2, 0.3, 4.6, 0.3, 0x7b4f8c)
    // Roof wings, lifted like a butterfly.
    kit.stick('plain', [cx, DECK + 5.6, z + side * 6.2], [cx, DECK + 6.4, z + side * 9], 0.2, 0x7b4f8c)
    kit.add('plain', 'box', cx, DECK + 5.6, z + side * 6.4, 50, 0.3, 6.6, 0x7b4f8c)
    kit.add('glow', 'box', cx, DECK + 5.5, z + side * 6.4, 46, 0.08, 0.3, 0xffe2ab)
    // Stairs down to the footpath
    for (let i = 0; i < 15; i++) {
      kit.add('plain', 'box', cx + 25 + i * 0.55, 0, z + side * 9.4, 0.56, DECK + 0.9 - i * 0.62, 2, 0xd6ccbf)
    }
    kit.wall(cx + 29, z + side * 9.4, 8.6, 2, DECK)
    kit.sign({ kannada: 'ಮೆಟ್ರೋ ನಿಲ್ದಾಣ', english: 'Metro Station', paint: '#5a2f72', ink: '#fff3dc' }, cx, DECK + 0.2, z + side * 9.25, 9, 1.7, side > 0 ? 0 : Math.PI)
  }
}
