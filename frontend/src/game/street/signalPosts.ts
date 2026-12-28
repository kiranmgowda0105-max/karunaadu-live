import * as THREE from 'three'
import type { Obstacle } from '../collisions.ts'
import { ModelBuilder, PAINT } from '../modelBuilder.ts'
import { lightFor, signalClock, SIGNAL_POSTS, type Light, type Post } from '../signals.ts'
import { roadGap } from '../world/network.ts'

const MOST = 40
const REACH = 130
const LAMPS: { light: Light; on: THREE.Color; off: THREE.Color }[] = [
  { light: 'red', on: new THREE.Color(0xff3b2a), off: new THREE.Color(0x3a1614) },
  { light: 'amber', on: new THREE.Color(0xffb02a), off: new THREE.Color(0x3a2a12) },
  { light: 'green', on: new THREE.Color(0x35e07a), off: new THREE.Color(0x10301f) },
]
// Never in the middle of another road.
const POSTS = SIGNAL_POSTS.filter(({ x, z }) => roadGap(x, z) > 0.25)

/** The traffic lights near the player. Two draw calls for all of them. */
export class SignalPosts {
  readonly group = new THREE.Group()
  private readonly poles: THREE.InstancedMesh
  private readonly lamps: THREE.InstancedMesh
  private near: Post[] = []
  private wait = 0

  constructor() {
    const metal = 0x3d3a42
    const pole = new ModelBuilder()
      .rod(0, 2.6, 0, 0.075, 5.2, metal)
      .rod(1.25, 5.1, 0, 0.05, 2.6, metal, { rz: Math.PI / 2 })
      .rounded(0, 3.05, 0.02, 0.36, 1.05, 0.24, 0x211f26, 0.06)
      .rounded(2.3, 4.85, 0.02, 0.36, 1.05, 0.24, 0x211f26, 0.06)
      .box(0, 0.35, 0, 0.17, 0.5, 0.17, 0xf2c230)
      .geometry()
    this.poles = new THREE.InstancedMesh(pole, PAINT.clone(), MOST)
    this.poles.castShadow = true
    this.lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.115, 10, 7), new THREE.MeshBasicMaterial(), MOST * 6)
    this.poles.count = this.lamps.count = 0
    this.poles.frustumCulled = this.lamps.frustumCulled = false
    this.group.add(this.poles, this.lamps)
  }

  update(dt: number, x: number, z: number) {
    this.wait -= dt
    if (this.wait > 0) return
    this.wait = 0.25
    this.near = POSTS.map((post) => ({ post, far: Math.hypot(post.x - x, post.z - z) }))
      .filter(({ far }) => far < REACH)
      .sort((a, b) => a.far - b.far)
      .slice(0, MOST)
      .map(({ post }) => post)
    const [matrix, lamp] = [new THREE.Matrix4(), new THREE.Matrix4()]
    const now = signalClock()
    this.near.forEach((post, i) => {
      matrix.makeRotationY(post.heading).setPosition(post.x, 0.1, post.z)
      this.poles.setMatrixAt(i, matrix)
      const light = lightFor(post.way, now)
      for (const head of [0, 1]) {
        LAMPS.forEach((each, n) => {
          const at = i * 6 + head * 3 + n
          lamp.makeTranslation(head ? 2.3 : 0, (head ? 4.85 : 3.05) + 0.32 - n * 0.32, 0.13).premultiply(matrix)
          this.lamps.setMatrixAt(at, lamp)
          this.lamps.setColorAt(at, each.light === light ? each.on : each.off)
        })
      }
    })
    this.poles.count = this.near.length
    this.lamps.count = this.near.length * 6
    this.poles.instanceMatrix.needsUpdate = this.lamps.instanceMatrix.needsUpdate = true
    if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true
  }

  obstaclesNear(x: number, z: number): Obstacle[] {
    return this.near.filter((p) => Math.abs(p.x - x) < 10 && Math.abs(p.z - z) < 10).map((p) => ({ kind: 'circle', x: p.x, z: p.z, r: 0.12 }))
  }
}
