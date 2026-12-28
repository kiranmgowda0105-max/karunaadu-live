import * as THREE from 'three'
import { playReel, ReelMaker } from './reel.ts'

// The flags. Blender blew real cloth about in the wind (tools/blender/culture.py), and this file has three seconds of it.
// The flag is yellow above red, the plain flag that people in Karnataka fly. It has no party sign and no emblem.

type Head = { rate: number; cloths: Record<'flag' | 'bunting', { points: number; pictures: number; index: number[]; /** 0 yellow, 1 red, 2 rope. */ colors: number[]; at: number }> }
export type Cloth = { shape: THREE.BufferGeometry; material: THREE.Material }

const PAINTS = [0xffc81a, 0xd01f2c, 0xe6dcc0].map((paint) => new THREE.Color(paint))
let found: Promise<Record<'flag' | 'bunting', Cloth>> | null = null

/** flag is 1.5 by 1 metres with its pole at x = 0. bunting is a string that is 1 wide, so it can be stretched over a street. */
export const loadCloths = () => (found ??= load())

async function load() {
  const reply = await fetch('/models/cloths.bin')
  if (!reply.ok) throw new Error('No cloths')
  const file = await reply.arrayBuffer()
  const length = new DataView(file).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, length))) as Head
  const make = (name: 'flag' | 'bunting'): Cloth => {
    const { points, pictures, index, colors, at } = head.cloths[name]
    const count = points * pictures * 3
    const places = new Int16Array(file, 4 + length + at, count)
    const ways = new Int8Array(file, 4 + length + at + count * 2, count)
    const maker = new ReelMaker(points, pictures, head.rate)
    for (let i = 0; i < points * pictures; i++) {
      const [a, b, c] = [i * 3, i * 3 + 1, i * 3 + 2]
      maker.set(Math.floor(i / points), i % points, places[a] / 4000, places[b] / 4000, places[c] / 4000, ways[a] / 127, ways[b] / 127, ways[c] / 127)
    }
    const shape = new THREE.BufferGeometry().setIndex(index)
    shape.userData.shared = true
    shape.setAttribute('position', new THREE.BufferAttribute(new Float32Array(places.subarray(0, points * 3)).map((v) => v / 4000), 3))
    shape.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors.flatMap((color) => PAINTS[color].toArray())), 3))
    return { shape, material: playReel(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), maker.done()) }
  }
  return { flag: make('flag'), bunting: make('bunting') }
}
