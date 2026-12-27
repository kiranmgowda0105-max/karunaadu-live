import * as THREE from 'three'
import { overlap, type Obstacle } from '../collisions.ts'
import { parkedScooter } from '../street/parkedScooter.ts'
import { SignSheet, type SignText } from '../signs.ts'
import { CASTS_SHADOW, makeMaterials, type MaterialName } from './materials.ts'
import { seededRandom } from './textures.ts'

// Every simple shape stands on y = 0 and is 1 metre in size, so it can be stretched to fit.
const SHAPES = {
  box: () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 14).translate(0, 0.5, 0),
  pole: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 6).translate(0, 0.5, 0),
  cone: () => new THREE.ConeGeometry(0.5, 1, 9).translate(0, 0.5, 0),
  roof: () => new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
  dome: () => new THREE.SphereGeometry(0.5, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2, 1),
  ball: () => new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.5, 0),
  scooterRed: () => parkedScooter(0xb8402f),
  scooterBlue: () => parkedScooter(0x35608f),
  scooterCream: () => parkedScooter(0xe6dcc6),
}
export type Shape = keyof typeof SHAPES

type Piece = { matrix: THREE.Matrix4; color: THREE.Color }
type Quads = { position: number[]; uv: number[] }
type Chunk = { x: number; z: number; pieces: Map<string, Piece[]>; signs: Quads; extras: THREE.Object3D[] }

const CHUNK = 90
const UP = new THREE.Vector3(0, 1, 0)

/**
 * The box of parts that every area and building is made from.
 * It sorts the parts into 90 metre squares. Inside a square, all boxes of one material are drawn
 * in one go (instancing), and squares far from the player are switched off.
 */
export class CityKit {
  readonly obstacles: Obstacle[] = []
  readonly random = seededRandom(20261227)
  readonly signs = new SignSheet()
  private readonly chunks = new Map<string, Chunk>()
  private readonly high: boolean

  constructor(high: boolean) {
    this.high = high
  }

  pick<T>(list: readonly T[]) {
    return list[Math.floor(this.random() * list.length)]
  }

  between(min: number, max: number) {
    return min + this.random() * (max - min)
  }

  /** x, y, z is the middle of the base. turn is in radians. */
  add(material: MaterialName, shape: Shape, x: number, y: number, z: number, w: number, h: number, d: number, color = 0xffffff, turn = 0) {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(UP, turn),
      new THREE.Vector3(w, h, d),
    )
    // Low quality leaves out the smallest things, such as fruit and railing posts.
    if (!this.high && material !== 'painted' && Math.max(w, h, d) < 0.95) return
    this.addMatrix(material, shape, matrix, color)
  }

  /** A straight stick between two points: wires, ropes and slanted poles. */
  stick(material: MaterialName, from: [number, number, number], to: [number, number, number], thickness: number, color: number) {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const direction = b.clone().sub(a)
    const length = direction.length()
    const turn = new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize())
    this.addMatrix(material, 'pole', new THREE.Matrix4().compose(a, turn, new THREE.Vector3(thickness, length, thickness)), color)
  }

  /** A sign's middle is at x, y, z. turn 0 faces south. */
  sign(text: SignText, x: number, y: number, z: number, w: number, h: number, turn: number) {
    this.quad(this.signs.place(text, w, h), x, y, z, w, h, turn)
  }

  /** Any flat picture from the sign sheet. */
  quad(on: { left: number; right: number; top: number; bottom: number }, x: number, y: number, z: number, w: number, h: number, turn: number) {
    const { position, uv } = this.chunkAt(x, z).signs
    const [rx, rz] = [Math.cos(turn) * (w / 2), -Math.sin(turn) * (w / 2)]
    const corner = (side: number, up: number, u: number, v: number) => {
      position.push(x + rx * side, y + (up * h) / 2, z + rz * side)
      uv.push(u, v)
    }
    corner(-1, -1, on.left, on.bottom)
    corner(1, -1, on.right, on.bottom)
    corner(1, 1, on.right, on.top)
    corner(-1, -1, on.left, on.bottom)
    corner(1, 1, on.right, on.top)
    corner(-1, 1, on.left, on.top)
  }

  /** A box you can't walk or drive through. */
  wall(x: number, z: number, w: number, d: number, height?: number) {
    this.obstacles.push({ kind: 'box', minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, height })
  }

  /** A round thing you can't go through, such as a tree trunk. */
  post(x: number, z: number, r: number) {
    this.obstacles.push({ kind: 'circle', x, z, r })
  }

  /** Is something solid already here? */
  blocked(x: number, z: number, r: number) {
    return this.obstacles.some((o) => overlap(x, z, r, o))
  }

  /** Something made another way that should also be hidden when far. */
  extra(object: THREE.Object3D, x: number, z: number) {
    this.chunkAt(x, z).extras.push(object)
  }

  build() {
    const materials = makeMaterials(this.high)
    const signMaterial = this.signs.material()
    const shapes = new Map<Shape, THREE.BufferGeometry>()
    const shapeOf = (name: Shape) => {
      if (!shapes.has(name)) shapes.set(name, SHAPES[name]())
      return shapes.get(name)!
    }
    const group = new THREE.Group()
    const chunks: { x: number; z: number; group: THREE.Group }[] = []
    for (const { x, z, pieces, signs, extras } of this.chunks.values()) {
      const chunk = new THREE.Group()
      for (const [key, list] of pieces) {
        const [material, shape] = key.split(' ') as [MaterialName, Shape]
        const mesh = new THREE.InstancedMesh(shapeOf(shape), materials[material], list.length)
        list.forEach((piece, i) => {
          mesh.setMatrixAt(i, piece.matrix)
          mesh.setColorAt(i, piece.color)
        })
        mesh.castShadow = CASTS_SHADOW[material]
        mesh.receiveShadow = !['glow', 'wire', 'leaves'].includes(material)
        chunk.add(mesh)
      }
      if (signs.position.length) {
        const quads = new THREE.BufferGeometry()
        quads.setAttribute('position', new THREE.Float32BufferAttribute(signs.position, 3))
        quads.setAttribute('uv', new THREE.Float32BufferAttribute(signs.uv, 2))
        chunk.add(new THREE.Mesh(quads, signMaterial))
      }
      if (extras.length) chunk.add(...extras)
      chunk.matrixAutoUpdate = false
      group.add(chunk)
      chunks.push({ x, z, group: chunk })
    }
    return { group, chunks }
  }

  private addMatrix(material: MaterialName, shape: Shape, matrix: THREE.Matrix4, color: number) {
    const { pieces } = this.chunkAt(matrix.elements[12], matrix.elements[14])
    const key = `${material} ${shape}`
    const list = pieces.get(key)
    const piece = { matrix, color: new THREE.Color(color) }
    if (list) list.push(piece)
    else pieces.set(key, [piece])
  }

  private chunkAt(x: number, z: number) {
    const cx = Math.floor(x / CHUNK)
    const cz = Math.floor(z / CHUNK)
    const key = `${cx},${cz}`
    let chunk = this.chunks.get(key)
    if (!chunk) {
      chunk = { x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK, pieces: new Map(), signs: { position: [], uv: [] }, extras: [] }
      this.chunks.set(key, chunk)
    }
    return chunk
  }
}
