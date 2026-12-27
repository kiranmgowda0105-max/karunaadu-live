import * as THREE from 'three'
import type { Obstacle } from './collisions.ts'
import { makeSign } from './signs.ts'
import { ToyBatch } from './toyBatch.ts'

// The map, seen from above. North (-z) is the landmark; roads make a 2 x 2 grid of blocks.
const ROADS_X = [-80, 0, 80]
const ROADS_Z = [0, 80, 160]
const ROAD_HALF = 7
const EDGE = { minX: -122, maxX: 122, minZ: -78, maxZ: 200 }

const COLORS = {
  grass: 0x7f9f58,
  lawn: 0x8fb35f,
  road: 0x514a55,
  paint: 0xf4e3c4,
  pavement: 0xd9bf9f,
  granite: 0xe6d3b8,
  graniteDark: 0xc7ae90,
  gold: 0xf2b63c,
  trunk: 0x7a5238,
  glow: 0xffd58a,
}
const LEAVES = [0x5f8f4a, 0x729f4e, 0x4f7f4c]
const PINK_BLOSSOM = [0xf08fb0, 0xf7a8c0, 0xe87ba2]
const WALLS = [0xf2a65a, 0xf6cf8b, 0xe98a6b, 0x8fc1b5, 0xd9a5b3, 0xf3e0bd, 0x9fb4d8]

/** Same numbers every time, so every player sees the same city. */
function seededRandom(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

export function buildCity() {
  const group = new THREE.Group()
  const obstacles: Obstacle[] = []
  const random = seededRandom(20261227)
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]

  const solid = new ToyBatch(new THREE.MeshLambertMaterial({ flatShading: true }))
  // Flat things on the ground only catch shadows. Lights ignore the sun, so they seem to glow.
  const ground = new ToyBatch(new THREE.MeshLambertMaterial(), false)
  const lights = new ToyBatch(new THREE.MeshBasicMaterial(), false)

  const block = (x: number, z: number, w: number, d: number, height?: number) =>
    obstacles.push({ kind: 'box', minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, height })
  const post = (x: number, z: number, r: number) => obstacles.push({ kind: 'circle', x, z, r })

  // --- Ground and roads ---
  function addGround() {
    ground.add('box', 0, -1, 60, 1200, 1, 1200, COLORS.grass)
    for (const x of ROADS_X) ground.add('box', x, 0, 80, ROAD_HALF * 2, 0.04, 174, COLORS.road)
    for (const z of ROADS_Z) ground.add('box', 0, 0, z, 174, 0.05, ROAD_HALF * 2, COLORS.road)
    for (const x of [-40, 40]) for (const z of [40, 120]) ground.add('box', x, 0, z, 66, 0.12, 66, COLORS.pavement)

    const nearCrossing = (along: number, roads: number[]) => roads.some((r) => Math.abs(along - r) < 13)
    for (let z = 3; z < 166; z += 6) {
      if (!nearCrossing(z, ROADS_Z)) for (const x of ROADS_X) ground.add('box', x, 0, z, 0.25, 0.07, 2.6, COLORS.paint)
    }
    for (let x = -84; x < 86; x += 6) {
      if (!nearCrossing(x, ROADS_X)) for (const z of ROADS_Z) ground.add('box', x, 0, z, 2.6, 0.07, 0.25, COLORS.paint)
    }
    // Zebra crossings on the main road.
    for (const z of [10, 70, 90, 150]) {
      for (let x = -5.6; x <= 5.7; x += 1.6) ground.add('box', x, 0, z, 0.8, 0.08, 3, COLORS.paint)
    }
  }

  // --- Small things ---
  function tree(x: number, z: number, size = 1, leaves = LEAVES) {
    const turn = random() * 6
    solid.add('cylinder', x, 0, z, 0.55 * size, 3.4 * size, 0.55 * size, COLORS.trunk)
    solid.add('ball', x, 2.4 * size, z, 4.6 * size, 3.8 * size, 4.6 * size, pick(leaves), turn)
    solid.add('ball', x + 1.1 * size, 3.7 * size, z + 0.5 * size, 3 * size, 2.7 * size, 3 * size, pick(leaves), turn)
    solid.add('ball', x - 1 * size, 3.4 * size, z - 0.8 * size, 2.8 * size, 2.5 * size, 2.8 * size, pick(leaves), turn)
    post(x, z, 0.45 * size)
  }

  function palm(x: number, z: number) {
    solid.add('cylinder', x, 0, z, 0.4, 7, 0.4, 0x9a7350)
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      solid.add('ball', x + Math.cos(a) * 1.4, 6.5, z + Math.sin(a) * 1.4, 3.2, 0.5, 0.8, 0x6b9a4d, -a)
    }
    post(x, z, 0.4)
  }

  function lamp(x: number, z: number) {
    solid.add('cylinder', x, 0, z, 0.18, 5, 0.18, 0x4b4350)
    lights.add('ball', x, 4.9, z, 0.75, 0.75, 0.75, COLORS.glow)
    post(x, z, 0.2)
  }

  function windows(x: number, z: number, w: number, h: number, d: number, from: number) {
    for (let y = from; y < h - 1.4; y += 3) {
      for (let side = 0; side < 4; side++) {
        const alongX = side % 2 === 0
        const length = alongX ? w : d
        const sign = side < 2 ? 1 : -1
        for (let a = -length / 2 + 1.8; a < length / 2 - 1; a += 3) {
          const lit = random() < 0.45
          const batch = lit ? lights : solid
          const px = alongX ? x + a : x + sign * (w / 2)
          const pz = alongX ? z + sign * (d / 2) : z + a
          batch.add('box', px, y, pz, alongX ? 1.3 : 0.16, 1.5, alongX ? 0.16 : 1.3, lit ? COLORS.glow : 0x6d6a86)
        }
      }
    }
  }

  function flats(x: number, z: number, w: number, h: number, d: number, color = pick(WALLS)) {
    solid.add('box', x, 0, z, w, h, d, color)
    solid.add('box', x, h, z, w + 0.6, 0.5, d + 0.6, 0xf7ead2)
    solid.add('cylinder', x + w / 5, h + 0.5, z, 2, 1.8, 2, 0x3f4654) // The black water tank on every roof.
    windows(x, z, w, h, d, 1.4)
    block(x, z, w, d)
  }

  function house(x: number, z: number) {
    solid.add('box', x, 0, z, 9, 4, 8, pick(WALLS))
    solid.add('roof', x, 4, z, 10.4, 3, 9.4, 0xc4553b)
    windows(x, z, 9, 5, 8, 1.2)
    block(x, z, 9, 8)
  }

  /** face: 1 looks east (+x), -1 looks west (-x). */
  function shop(x: number, z: number, face: 1 | -1, kannada: string, english: string, paint: string, ink: string) {
    const h = 6 + Math.floor(random() * 3)
    solid.add('box', x, 0, z, 9, h, 10, pick(WALLS))
    solid.add('box', x, h, z, 9.5, 0.4, 10.5, 0xf7ead2)
    const front = x + face * 4.5
    lights.add('box', front, 0.2, z, 0.2, 2.5, 7.6, 0xffc777)
    solid.add('box', front + face * 0.1, 0.1, z, 0.5, 1, 6.4, 0x8a5a3c) // The counter.
    for (let i = 0; i < 8; i++) {
      solid.add('box', front + face * 0.9, 2.85, z - 4.2 + i * 1.2, 1.9, 0.16, 1.2, i % 2 ? 0xfff3dc : new THREE.Color(paint).getHex())
    }
    const sign = makeSign(kannada, english, 8.6, 2.3, paint, ink)
    sign.position.set(front + face * 0.25, 4.3, z)
    sign.rotation.y = (face * Math.PI) / 2
    group.add(sign)
    block(x, z, 9, 10)
  }

  // --- The four blocks ---
  function addPark() {
    ground.add('box', -40, 0, 40, 62, 0.16, 62, COLORS.lawn)
    ground.add('box', -40, 0, 40, 3, 0.2, 62, 0xe6c9a0)
    ground.add('box', -40, 0, 40, 62, 0.2, 3, 0xe6c9a0)
    ground.add('cylinder', -57, 0, 56, 20, 0.24, 20, 0x8fc4cf)
    post(-57, 56, 10)

    // A bandstand in the middle.
    ground.add('cylinder', -40, 0, 40, 13, 0.3, 13, COLORS.granite)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      solid.add('cylinder', -40 + Math.cos(a) * 4.6, 0.3, 40 + Math.sin(a) * 4.6, 0.4, 3.6, 0.4, 0xfff3dc)
    }
    solid.add('cylinder', -40, 3.9, 40, 11, 0.4, 11, 0xfff3dc)
    solid.add('cone', -40, 4.3, 40, 11, 3, 11, 0xc4553b)
    post(-40, 40, 5.4)

    for (let i = 0; i < 26; i++) {
      const x = -68 + random() * 56
      const z = 12 + random() * 56
      const onPath = Math.abs(x + 40) < 4 || Math.abs(z - 40) < 4
      if (onPath || Math.hypot(x + 57, z - 56) < 13 || Math.hypot(x + 40, z - 40) < 10) continue
      tree(x, z, 0.9 + random() * 0.6, random() < 0.3 ? PINK_BLOSSOM : LEAVES)
    }
    const sign = makeSign('ಉದ್ಯಾನ', 'Park', 6, 1.9, '#2f6b45', '#fff3dc')
    sign.position.set(-9.3, 2.4, 46)
    sign.rotation.y = Math.PI / 2
    group.add(sign)
    for (const z of [43.4, 48.6]) {
      solid.add('cylinder', -9.5, 0, z, 0.3, 3.4, 0.3, 0x5b4636)
      post(-9.5, z, 0.2)
    }
  }

  function addShops() {
    shop(15.5, 18, -1, 'ತಿಂಡಿ ಮನೆ', 'Tiffin House', '#c8402f', '#fff3dc')
    shop(15.5, 31, -1, 'ಪುಸ್ತಕ ಮಳಿಗೆ', 'Book Shop', '#23527a', '#ffe9b8')
    shop(15.5, 44, -1, 'ಹೂವಿನ ಅಂಗಡಿ', 'Flower Shop', '#f4b63f', '#6b1f3a')
    shop(15.5, 57, -1, 'ಚಹಾ ಅಂಗಡಿ', 'Tea Shop', '#2f6b45', '#fff3dc')
    flats(38, 22, 15, 20, 15)
    flats(60, 24, 14, 14, 16)
    flats(38, 56, 16, 15, 16)
    flats(60, 57, 14, 24, 15)
    for (const [x, z] of [[27, 38], [49, 40], [70, 40], [28, 66]]) tree(x, z)
  }

  function addMarket() {
    shop(-15.5, 98, 1, 'ತರಕಾರಿ ಅಂಗಡಿ', 'Vegetable Shop', '#4b8b3b', '#fff3dc')
    shop(-15.5, 111, 1, 'ಸಿಹಿ ತಿಂಡಿ', 'Sweets', '#d9577a', '#fff3dc')
    shop(-15.5, 124, 1, 'ಬಟ್ಟೆ ಅಂಗಡಿ', 'Clothes Shop', '#6a4a93', '#ffe9b8')
    shop(-15.5, 137, 1, 'ಸೈಕಲ್ ರಿಪೇರಿ', 'Cycle Repair', '#23527a', '#fff3dc')
    for (const x of [-34, -49, -64]) for (const z of [98, 116, 136]) house(x, z)
    for (const [x, z] of [[-41, 107], [-57, 126], [-41, 128], [-56, 106], [-27, 146]]) tree(x, z)
  }

  function addOffices() {
    flats(28, 104, 18, 30, 16, 0x8fb7c9)
    flats(56, 102, 16, 22, 18, 0xb7a5cf)
    flats(30, 136, 20, 18, 16, 0xf0c9a0)
    flats(58, 136, 16, 34, 16, 0x9fc4bd)
    for (const [x, z] of [[14, 98], [14, 110], [15, 140], [43, 119], [70, 119]]) tree(x, z, 1, PINK_BLOSSOM)

    // Bus stop on the left side of the main road, as you drive south.
    for (const z of [121, 127]) {
      solid.add('cylinder', 10.8, 0, z, 0.2, 3, 0.2, 0x4b4350)
      post(10.8, z, 0.2)
    }
    solid.add('box', 10, 3, 124, 2.6, 0.2, 7.5, 0xc8402f)
    solid.add('box', 10.6, 0.5, 124, 0.7, 0.15, 5, 0x8a5a3c)
    const sign = makeSign('ಬಸ್ ನಿಲ್ದಾಣ', 'Bus Stop', 5, 1.4, '#c8402f', '#fff3dc')
    sign.position.set(8.6, 4, 124)
    sign.rotation.y = -Math.PI / 2
    group.add(sign)
  }

  // --- The landmark: our own toy building, inspired by Bengaluru's granite assembly hall ---
  function addLandmark() {
    const z = -46
    ground.add('box', 0, 0, -38, 150, 0.1, 58, COLORS.lawn)
    ground.add('box', 0, 0, -19, 22, 0.16, 26, 0xe6c9a0)

    solid.add('box', 0, 0, z, 92, 2, 27, COLORS.graniteDark)
    solid.add('box', 0, 2, z, 88, 11, 22, COLORS.granite)
    solid.add('box', 0, 7.2, z, 89, 0.6, 23, COLORS.graniteDark)
    solid.add('box', 0, 13, z, 91, 0.9, 25, COLORS.graniteDark)
    block(0, z, 92, 27)
    for (let x = -42; x <= 42; x += 4) {
      if (Math.abs(x) < 14) continue
      solid.add('cylinder', x, 2, z + 11.9, 0.9, 11, 0.9, COLORS.granite)
      lights.add('box', x + 2, 3.4, z + 11, 1.5, 2.6, 0.3, COLORS.glow)
      lights.add('box', x + 2, 8.8, z + 11, 1.5, 2.6, 0.3, COLORS.glow)
    }

    // Front porch: wide steps, tall pillars and a heavy top.
    for (let i = 0; i < 8; i++) solid.add('box', 0, 0, z + 21 - i * 0.6, 26, 0.25 * (i + 1), 10, COLORS.granite)
    block(0, z + 18, 26, 14, 16)
    for (let x = -11.5; x <= 11.6; x += 23 / 7) solid.add('cylinder', x, 2, z + 16.5, 1.2, 12, 1.2, COLORS.granite)
    lights.add('box', 0, 2, z + 11.1, 5, 7, 0.3, COLORS.glow)
    solid.add('box', 0, 14, z + 14, 27, 1.5, 9, COLORS.graniteDark)
    solid.add('box', 0, 15.5, z + 4, 24, 3.4, 22, COLORS.granite)
    solid.add('box', 0, 18.9, z + 2, 17, 2.4, 16, COLORS.graniteDark)

    dome(0, 21.3, z + 2, 12)
    for (const x of [-41, 41]) for (const dz of [-8, 8]) dome(x, 13.9, z + dz, 5)
    for (const x of [-20, 20]) dome(x, 13.9, z + 6, 6)

    const sign = makeSign('ಕರುನಾಡು ಸೌಧ', 'Karunaadu Soudha', 13, 2.5, '#c7ae90', '#5a3420')
    sign.position.set(0, 17.2, z + 15.1)
    group.add(sign)

    for (const x of [-58, -36, -24, 24, 36, 58]) palm(x, -17)
    for (const x of [-66, 66]) for (const tz of [-30, -46, -60]) tree(x, tz, 1.4)
    for (const x of [-13, 13]) for (const lz of [-10, -20]) lamp(x, lz)
  }

  function dome(x: number, y: number, z: number, size: number) {
    solid.add('cylinder', x, y, z, size * 0.95, size * 0.35, size * 0.95, COLORS.granite)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      solid.add('cylinder', x + Math.cos(a) * size * 0.48, y, z + Math.sin(a) * size * 0.48, size * 0.09, size * 0.38, size * 0.09, COLORS.graniteDark)
    }
    solid.add('cylinder', x, y + size * 0.35, z, size * 1.1, size * 0.06, size * 1.1, COLORS.graniteDark)
    solid.add('dome', x, y + size * 0.41, z, size, size * 0.52, size, COLORS.granite)
    solid.add('cylinder', x, y + size * 0.9, z, size * 0.1, size * 0.14, size * 0.1, COLORS.gold)
    solid.add('cone', x, y + size * 1.02, z, size * 0.09, size * 0.3, size * 0.09, COLORS.gold)
  }

  // --- Around the edges ---
  function addSurroundings() {
    // Blossom trees in the gaps between shops, and lamps along the main road.
    for (const z of [24.5, 37.5, 50.5]) tree(9.6, z, 0.75, PINK_BLOSSOM)
    for (const z of [18, 31, 58]) tree(-10, z, 0.85, PINK_BLOSSOM)
    for (const z of [104.5, 117.5, 130.5]) tree(-9.6, z, 0.75, PINK_BLOSSOM)
    for (const z of [12, 40, 68, 92, 118, 146]) for (const x of [-7.9, 7.9]) lamp(x, z)

    for (let z = 10; z < 160; z += 22) {
      for (const side of [-1, 1]) {
        if (random() < 0.7) flats(side * (100 + random() * 6), z, 14, 9 + random() * 16, 14)
        else for (const dz of [-5, 5]) tree(side * 96, z + dz, 1.3)
      }
    }
    for (let x = -72; x <= 72; x += 24) {
      if (Math.abs(x) > 12) flats(x, 182 + random() * 5, 16, 9 + random() * 12, 13)
    }

    // A welcome arch at the south end of the main road.
    for (const x of [-9, 9]) {
      solid.add('box', x, 0, 171, 1.6, 9, 1.6, 0xc8402f)
      block(x, 171, 1.6, 1.6)
    }
    solid.add('box', 0, 8.6, 171, 21, 0.6, 2, COLORS.gold)
    const arch = makeSign('ಬೆಂಗಳೂರಿಗೆ ಸ್ವಾಗತ', 'Welcome to Bengaluru', 16, 3, '#f4c23f', '#8c1f1f')
    arch.position.set(0, 7, 170)
    arch.rotation.y = Math.PI
    group.add(arch)
    const archBack = arch.clone()
    archBack.position.z = 172
    archBack.rotation.y = 0
    group.add(archBack)

    // Far hills, softened by the fog.
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2
      const far = 300 + random() * 90
      const size = 90 + random() * 90
      solid.add('ball', Math.cos(a) * far, -size * 0.32, 60 + Math.sin(a) * far, size * 1.6, size * 0.62, size * 1.3, 0x8d7f9a, a)
    }
    // Hedges mark the end of the world.
    const midX = (EDGE.minX + EDGE.maxX) / 2
    const midZ = (EDGE.minZ + EDGE.maxZ) / 2
    const width = EDGE.maxX - EDGE.minX
    const depth = EDGE.maxZ - EDGE.minZ
    for (const [x, z, w, d] of [
      [midX, EDGE.minZ, width, 2],
      [midX, EDGE.maxZ, width, 2],
      [EDGE.minX, midZ, 2, depth],
      [EDGE.maxX, midZ, 2, depth],
    ]) {
      solid.add('box', x, 0, z, w, 2, d, 0x5b8447)
      block(x, z, w, d, 2)
    }
  }

  addGround()
  addPark()
  addShops()
  addMarket()
  addOffices()
  addLandmark()
  addSurroundings()

  const groundGroup = ground.build()
  groundGroup.children.forEach((mesh) => (mesh.receiveShadow = true))
  group.add(solid.build(), groundGroup, lights.build())
  return { group, obstacles }
}
