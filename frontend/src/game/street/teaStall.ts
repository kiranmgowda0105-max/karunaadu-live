import type { CityKit } from '../world/kit.ts'
import { groundHeight } from '../world/plan.ts'

/** A small roadside tea cart. turn 0 means the customers stand on the south side. */
export function teaStall(kit: CityKit, x: number, z: number, turn: number) {
  const y = groundHeight(x, z)
  const [ax, az] = [Math.cos(turn), -Math.sin(turn)]
  const [ox, oz] = [Math.sin(turn), Math.cos(turn)]
  const at = (across: number, out: number): [number, number] => [x + ax * across + ox * out, z + az * across + oz * out]
  const put = (shape: 'box' | 'cylinder' | 'ball', across: number, up: number, out: number, w: number, h: number, d: number, color: number) =>
    kit.add('plain', shape, at(across, out)[0], y + up, at(across, out)[1], w, h, d, color, turn)

  put('box', 0, 0.35, 0, 2.4, 0.65, 1.1, 0x2f7d8a)
  put('box', 0, 1, 0, 2.6, 0.08, 1.25, 0xd9d2c6)
  for (const a of [-0.8, 0.8]) for (const o of [-0.5, 0.5]) put('cylinder', a, 0, o, 0.5, 0.5, 0.12, 0x2a2730)
  for (const a of [-1.2, 1.2]) for (const o of [-0.52, 0.52]) put('cylinder', a, 1, o, 0.06, 1.35, 0.06, 0x4b4350)
  for (let i = 0; i < 6; i++) put('box', -1.25 + i * 0.5, 2.35, 0.1, 0.5, 0.07, 2, i % 2 ? 0xfff3dc : 0xc8402f)
  // Stove, kettle, milk pan, glasses and biscuit jars
  put('box', -0.7, 1.08, 0, 0.6, 0.16, 0.5, 0x3f3a40)
  put('cylinder', -0.7, 1.24, 0, 0.36, 0.3, 0.36, 0xb9b4ac)
  put('ball', -0.7, 1.46, 0, 0.3, 0.2, 0.3, 0xb9b4ac)
  for (let i = 0; i < 4; i++) {
    put('cylinder', 0.05 + i * 0.28, 1.08, -0.25, 0.22, 0.34, 0.22, [0xd9a04a, 0xc77a3f, 0xe6c98a, 0xa8553a][i])
    put('cylinder', 0.1 + i * 0.16, 1.08, 0.3, 0.09, 0.13, 0.09, 0xc98f5a)
  }
  const [lx, lz] = at(0, 0.7)
  kit.add('glow', 'ball', lx, y + 2.05, lz, 0.2, 0.2, 0.2, 0xffe0a0)
  const [sx, sz] = at(0, 1.13)
  kit.sign({ kannada: 'ಬಿಸಿ ಚಹಾ', english: 'Hot Tea', paint: '#c8402f', ink: '#fff3dc' }, sx, y + 2.66, sz, 2, 0.5, turn)
  put('box', 2.4, 0.42, 0.4, 1.5, 0.08, 0.4, 0x9a6b4a)
  put('box', 2.4, 0, 0.4, 1.2, 0.42, 0.1, 0x6b4634)
  kit.post(...at(0, 0), 1.15)
  kit.post(...at(2.4, 0.4), 0.5)
}
