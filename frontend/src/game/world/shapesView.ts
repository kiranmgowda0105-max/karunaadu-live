import * as THREE from 'three'
import { bottomOf, boundsOf, topOf, type Obstacle } from '../collisions.ts'
import { groundHeight } from './plan.ts'

const REACH = 55
/** Green: you can step on it. Red: a wall. Blue: a trunk, a pole or a pillar. Yellow: the outline of a building. */
const [STEP, WALL, POLE, BUILDING] = [0x3df06a, 0xff4a3d, 0x4ab4ff, 0xffd23d].map((color) => new THREE.Color(color))

/** Draws the invisible collision shapes as coloured lines, to check them by eye. */
export class ShapesView {
  readonly lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.9, fog: false }))
  private wait = 0

  constructor() {
    this.lines.frustumCulled = false
    this.lines.renderOrder = 10
  }

  update(x: number, z: number, solids: () => Obstacle[]) {
    if (this.wait-- > 0) return
    this.wait = 20
    const position: number[] = []
    const color: number[] = []
    for (const o of solids()) {
      const [minX, maxX, minZ, maxZ] = boundsOf(o)
      if (minX > x + REACH || maxX < x - REACH || minZ > z + REACH || maxZ < z - REACH) continue
      const ground = groundHeight(x, z)
      const [low, high] = [Math.max(0, bottomOf(o)), Math.min(topOf(o), 12)]
      const paint = high - ground <= 0.45 ? STEP : o.kind === 'circle' ? POLE : o.kind === 'prism' ? BUILDING : WALL
      const ring = ringOf(o)
      const line = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
        position.push(ax, ay, az, bx, by, bz)
        color.push(paint.r, paint.g, paint.b, paint.r, paint.g, paint.b)
      }
      ring.forEach(([x1, z1], i) => {
        const [x2, z2] = ring[(i + 1) % ring.length]
        line(x1, low + 0.01, z1, x2, low + 0.01, z2)
        line(x1, high + 0.01, z1, x2, high + 0.01, z2)
        line(x1, low, z1, x1, high, z1)
      })
    }
    this.lines.geometry.dispose()
    this.lines.geometry = new THREE.BufferGeometry()
      .setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
      .setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  }
}

function ringOf(o: Obstacle): [number, number][] {
  if (o.kind === 'prism') return o.points
  if (o.kind === 'wall') return [[o.x1, o.z1], [o.x2, o.z2]]
  if (o.kind === 'circle') return Array.from({ length: 10 }, (_, i) => [o.x + Math.cos(i * 0.6283) * o.r, o.z + Math.sin(i * 0.6283) * o.r])
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [o.x + a * o.w * o.c + b * o.d * o.s, o.z - a * o.w * o.s + b * o.d * o.c])
}
