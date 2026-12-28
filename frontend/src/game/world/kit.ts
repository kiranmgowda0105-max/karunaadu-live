import * as THREE from 'three'
import { boundsOf, boxAt, overlap, prismOf, type Obstacle } from '../collisions.ts'
import { parkedShape } from '../vehicles/makers.ts'
import type { VehicleKind } from '../driving.ts'
import { SignSheet, type SignText } from '../signs.ts'
import { CASTS_SHADOW, makeMaterials, type MaterialName, type SurfaceName } from './materials.ts'
import type { Point } from './network.ts'
import { KERB } from './plan.ts'
import { CARDS, placeOn, type Unit } from '../kit/cards.ts'
import type { Bunting } from '../culture/flags.ts'
import { trianglesOf } from './flat.ts'
import { solidOf } from './solids.ts'
import { seededRandom } from './textures.ts'

// Every simple shape stands on y = 0 and is 1 metre in size, so it can be stretched to fit.
const SHAPES = {
  box: () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  /** Smoother than a cylinder, for big round floors. */
  disc: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 72).translate(0, 0.5, 0),
  cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 14).translate(0, 0.5, 0),
  pole: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 6).translate(0, 0.5, 0),
  /** A tree trunk: wide at the roots, thinner higher up. */
  trunk: () => new THREE.LatheGeometry([[0.74, 0], [0.56, 0.05], [0.49, 0.16], [0.43, 0.6], [0.36, 1]].map(([r, y]) => new THREE.Vector2(r, y)), 10),
  cone: () => new THREE.ConeGeometry(0.5, 1, 9).translate(0, 0.5, 0),
  roof: () => new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
  dome: () => new THREE.SphereGeometry(0.5, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2, 1),
  crown: () => makeCrown(),
  ball: () => new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.5, 0),
  scooterRed: () => parkedShape('scooter', 0),
  scooterBlue: () => parkedShape('scooter', 1),
  scooterCream: () => parkedShape('scooter', 2),
  bikeBlack: () => parkedShape('bike', 0),
  bikeRed: () => parkedShape('bike', 1),
}
export type Shape = keyof typeof SHAPES

/** A round bunch of leaves: flat pictures that look outwards from the surface of a ball. */
function makeCrown() {
  const random = seededRandom(909)
  const [position, normal, uv, color, index]: number[][] = [[], [], [], [], []]
  const count = 24
  for (let i = 0; i < count; i++) {
    // Spread evenly over the ball, then nudged and tilted.
    const up = 1 - (2 * (i + 0.5)) / count
    const a = i * 2.4
    const flat = Math.sqrt(1 - up * up)
    const out = new THREE.Vector3(Math.cos(a) * flat, up, Math.sin(a) * flat)
    const facing = out.clone().add(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(1.1)).normalize()
    const side = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).cross(facing).normalize()
    const over = facing.clone().cross(side)
    const middle = out.clone().multiplyScalar(0.3 + random() * 0.06)
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = middle.clone().addScaledVector(side, s * 0.27).addScaledVector(over, t * 0.27)
      const n = p.clone().normalize()
      position.push(p.x, p.y + 0.5, p.z)
      normal.push(n.x, n.y, n.z)
      uv.push((s + 1) / 2, (t + 1) / 2)
      const light = 0.62 + 0.38 * Math.min(1, Math.max(0, p.y + 0.55)) // Darker below, where the crown shades itself.
      color.push(light, light, light)
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  }
  const crown = new THREE.BufferGeometry()
  crown.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  crown.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  crown.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  crown.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  crown.setIndex(index)
  return crown
}

type Piece = { matrix: THREE.Matrix4; color: THREE.Color; /** Where it is drawn, once the area is built. */ drawn: { mesh: THREE.InstancedMesh; i: number } | null }
type Quads = { position: number[]; uv: number[] }
type Surface = { position: number[]; normal: number[]; uv: number[]; color: number[]; index: number[] }
type Chunk = { x: number; z: number; pieces: Map<string, Piece[]>; surfaces: Map<SurfaceName, Surface>; signs: Quads; extras: THREE.Object3D[] }
/** A part of the city that is hidden when the player is further than reach (plus the view). */
export type Section = { x: number; z: number; group: THREE.Object3D; small?: THREE.Object3D }

/** Paint and signs that all areas use together. */
export type Shared = { high: boolean; paints: ReturnType<typeof makeMaterials>; signs: SignSheet }

const TWO_WHEELS = /^(scooter|bike)/
/** Which vehicle each parked shape becomes, and its paint. */
const PARKED = { scooterRed: ['scooter', 0], scooterBlue: ['scooter', 1], scooterCream: ['scooter', 2], bikeBlack: ['bike', 0], bikeRed: ['bike', 1] } satisfies Partial<Record<Shape, [VehicleKind, number]>>
/** A parked vehicle of the street. take removes the drawn one, because a real one stands in its place now. */
export type Parked = { id: string; kind: VehicleKind; paint: number; x: number; z: number; heading: number; take: () => void }

const CHUNK = 90
/** Shadows of repeated parts have their own paint. Sharing one with single parts makes three.js prepare it again and again. */
export const MANY_SHADOWS = new THREE.MeshDepthMaterial()
/** Things smaller than this are only drawn close by. */
const SMALL = 1.5
const UP = new THREE.Vector3(0, 1, 0)

/**
 * The box of parts that every area and building is made from.
 * It sorts the parts into 90 metre squares. Inside a square, all boxes of one material are drawn
 * in one go (instancing), and squares far from the player are switched off.
 */
export class CityKit {
  readonly obstacles: Obstacle[] = []
  readonly random: () => number
  readonly signs: SignSheet
  private readonly covers: Obstacle[] = []
  private readonly solid = new Map<string, Obstacle[]>()
  private readonly chunks = new Map<string, Chunk>()
  readonly high: boolean
  /** Places where the parks must stay open. */
  readonly clearings: ((x: number, z: number) => boolean)[] = []
  private pretending = false
  /** Draws a model from Blender. Only some areas have them. */
  place: ((unit: Unit) => void) | null = null

  private readonly paints: Shared['paints']

  constructor({ high, paints, signs }: Shared, seed: number) {
    this.high = high
    this.paints = paints
    this.signs = signs
    this.random = seededRandom(seed)
  }

  pick<T>(list: readonly T[]) {
    return list[Math.floor(this.random() * list.length)]
  }

  between(min: number, max: number) {
    return min + this.random() * (max - min)
  }

  /** x, y, z is the middle of the base. turn is in radians. What you can see here you can also bump into, unless it is soft. */
  add(material: MaterialName, shape: Shape, x: number, y: number, z: number, w: number, h: number, d: number, color = 0xffffff, turn = 0, soft = false) {
    const solid = soft ? null : solidOf(material, shape, x, y, z, w, h, d, turn)
    if (solid) this.solidThing(solid)
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(UP, turn),
      new THREE.Vector3(w, h, d),
    )
    // Low quality leaves out the smallest things, such as fruit and railing posts.
    if (!this.high && material !== 'painted' && Math.max(w, h, d) < 0.95) return
    // Leaves are bunches of flat pictures. Stems and garlands are solid.
    if (material !== 'leaves') this.addMatrix(material, shape, matrix, color)
    else if (shape === 'ball') this.addMatrix(material, 'crown', matrix, color)
    else this.addMatrix('plain', shape, matrix, color)
  }

  /** Scooters and bikes that a player may take. */
  readonly parked: Parked[] = []

  /** Strings of small flags over the streets. */
  readonly strings: Bunting[] = []

  /** Drawn together with all the others until someone takes it. */
  park(shape: keyof typeof PARKED, x: number, z: number, turn: number) {
    const solid = solidOf('painted', shape, x, 0.05, z, 1, 1, 1, turn)!
    this.solidThing(solid)
    const piece = this.addMatrix('painted', shape, new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0.05, z), 0xffffff)
    if (!piece) return
    const take = () => {
      Object.assign(solid, { bottom: -9, top: -8 }) // Nobody touches it any more.
      piece.matrix.makeScale(0, 0, 0)
      if (!piece.drawn) return
      piece.drawn.mesh.setMatrixAt(piece.drawn.i, piece.matrix)
      piece.drawn.mesh.instanceMatrix.needsUpdate = true
    }
    const [kind, paint] = PARKED[shape]
    // The place makes the name, so every browser gives it the same one.
    this.parked.push({ id: `p${Math.round(x * 10)}_${Math.round(z * 10)}`, kind, paint, x, z, heading: turn, take })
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

  /** An invisible box you can't walk or drive through. */
  wall(x: number, z: number, w: number, d: number, turn = 0, top?: number, bottom?: number) {
    this.solidThing(boxAt(x, z, w, d, turn, bottom, top))
  }

  /** Thin straight walls along a line, for example around water. */
  fence(corners: Point[], top?: number, closed = true) {
    for (let i = 0; i + (closed ? 0 : 1) < corners.length; i++) {
      const [[x1, z1], [x2, z2]] = [corners[i], corners[(i + 1) % corners.length]]
      this.solidThing({ kind: 'wall', x1, z1, x2, z2, top })
    }
  }

  /** A solid block in the real shape of a building. You can stand on its roof. */
  block(outline: Point[], top: number, bottom?: number) {
    this.solidThing(prismOf(outline, bottom, top))
  }

  /** One upright wall of a building, with cells windows across and up. */
  face(style: SurfaceName, [x1, z1]: Point, [x2, z2]: Point, bottom: number, top: number, cells: [number, number], color: THREE.Color) {
    const s = this.surface(style, (x1 + x2) / 2, (z1 + z2) / 2)
    const length = Math.hypot(x2 - x1, z2 - z1)
    const [nx, nz] = [(z2 - z1) / length, -(x2 - x1) / length]
    // A different starting window for each wall, so neighbours don't look the same.
    const [u, v] = [Math.floor(this.random() * 4) / 4, Math.floor(this.random() * 4) / 4]
    const [w, h] = [cells[0] / 4, cells[1] / 4]
    const start = s.position.length / 3
    s.position.push(x1, bottom, z1, x2, bottom, z2, x2, top, z2, x1, top, z1)
    s.uv.push(u + w, v, u, v, u, v + h, u + w, v + h)
    for (let i = 0; i < 4; i++) {
      s.normal.push(nx, 0, nz)
      s.color.push(color.r, color.g, color.b)
    }
    s.index.push(start, start + 2, start + 1, start, start + 3, start + 2)
  }

  /** A flat roof in the shape of the building. */
  roof(outline: Point[], y: number, color: THREE.Color) {
    const s = this.surface('plain', outline[0][0], outline[0][1])
    const start = s.position.length / 3
    for (const [x, z] of outline) {
      s.position.push(x, y, z)
      s.normal.push(0, 1, 0)
      s.uv.push(0, 0)
      s.color.push(color.r, color.g, color.b)
    }
    for (const i of trianglesOf([outline]).index) s.index.push(start + i)
  }

  /** What stands where. crown is how wide it is higher up. Used by tools/check-city.ts. */
  readonly things: { kind: string; x: number; z: number; r: number; crown: number }[] = []

  /** Says what stands here, and keeps the place free, so that nothing else is put there. It is not solid by itself. */
  claim(kind: string, x: number, z: number, r: number, crown = r) {
    if (!this.pretending) this.things.push({ kind, x, z, r, crown })
    this.remember({ kind: 'circle', x, z, r })
  }

  /** Is something solid already here? */
  blocked(x: number, z: number, r: number) {
    return (this.solid.get(`${Math.floor(x / 10)},${Math.floor(z / 10)}`) ?? []).some((o) => overlap(x, z, r, o))
  }

  /** Remembers the whole place that a building takes, with its steps, so nothing grows there. */
  cover(outline: Point[]) {
    this.covers.push(prismOf(outline))
  }

  /** Would something this wide touch a building? */
  covered(x: number, z: number, r = 0.01) {
    return this.covers.some((c) => overlap(x, z, r, c) !== null)
  }

  /** How much room there is around this place before the next building, at most `most`. */
  roomAt(x: number, z: number, most: number) {
    let room = most
    while (room > 0.4 && this.covered(x, z, room)) room -= 0.2
    return room
  }

  /** Does the work without building anything. It still uses the same random numbers and space, so the rest of the city doesn't change. */
  pretend(work: () => void) {
    this.pretending = true
    work()
    this.pretending = false
  }

  /** One model for the street, such as a lamp. Says no when this area is built from simple parts. */
  model(card: string, x: number, z: number, turn: number, size = 1) {
    if (!this.place) return false
    const unit: Unit = { card, look: 0, x, z, turn, scale: [size, size, size] }
    if (!this.pretending) this.place(unit)
    this.solidUnit(unit)
    return true
  }

  /** A model from Blender brings its own shapes. */
  solidUnit(unit: Unit) {
    const { solids, walls, h } = CARDS[unit.card]
    const [sx, sy, sz] = unit.scale
    const floor = KERB - 0.02
    for (const { x0, x1, z0, z1, height, from, turn = 0 } of solids) {
      const [x, z] = placeOn(unit, (x0 + x1) / 2, (z0 + z1) / 2)
      this.solidThing(boxAt(x, z, (x1 - x0) * sx, (z1 - z0) * sz, unit.turn + turn, from ? floor + from * sy : undefined, floor + height * sy))
    }
    for (const [x1, z1, x2, z2] of walls ?? []) this.fence([placeOn(unit, x1, z1), placeOn(unit, x2, z2)], floor + h * sy, false)
  }

  private solidThing(o: Obstacle) {
    if (!this.pretending) this.obstacles.push(o)
    this.remember(o)
  }

  private remember(o: Obstacle) {
    const [minX, maxX, minZ, maxZ] = boundsOf(o)
    for (let cx = Math.floor((minX - 3) / 10); cx <= Math.floor((maxX + 3) / 10); cx++) {
      for (let cz = Math.floor((minZ - 3) / 10); cz <= Math.floor((maxZ + 3) / 10); cz++) {
        const key = `${cx},${cz}`
        const list = this.solid.get(key)
        if (list) list.push(o)
        else this.solid.set(key, [o])
      }
    }
  }

  /** Something made another way that should also be hidden when far. */
  extra(object: THREE.Object3D, x: number, z: number) {
    this.chunkAt(x, z).extras.push(object)
  }

  /** Turns the sorted parts into meshes, one square at a time. */
  *build(signMaterial: THREE.Material): Generator<Section> {
    const { materials, surfaces: paints } = this.paints
    const shapes = new Map<Shape, THREE.BufferGeometry>()
    const shapeOf = (name: Shape) => {
      if (!shapes.has(name)) shapes.set(name, SHAPES[name]())
      return shapes.get(name)!
    }
    for (const { x, z, pieces, surfaces, signs, extras } of this.chunks.values()) {
      const chunk = new THREE.Group()
      const small = new THREE.Group()
      for (const [key, list] of pieces) {
        const [material, shape, size] = key.split(' ') as [MaterialName, Shape, string]
        const mesh = new THREE.InstancedMesh(shapeOf(shape), materials[material], list.length)
        list.forEach((piece, i) => {
          mesh.setMatrixAt(i, piece.matrix)
          mesh.setColorAt(i, piece.color)
          piece.drawn = { mesh, i }
        })
        mesh.castShadow = CASTS_SHADOW[material]
        if (!materials[material].alphaTest) mesh.customDepthMaterial = MANY_SHADOWS
        mesh.receiveShadow = !['glow', 'wire', 'leaves'].includes(material)
        ;(size === 'small' ? small : chunk).add(mesh)
      }
      for (const [name, s] of surfaces) {
        const walls = new THREE.BufferGeometry()
        walls.setAttribute('position', new THREE.Float32BufferAttribute(s.position, 3))
        walls.setAttribute('normal', new THREE.Float32BufferAttribute(s.normal, 3))
        walls.setAttribute('uv', new THREE.Float32BufferAttribute(s.uv, 2))
        walls.setAttribute('color', new THREE.Float32BufferAttribute(s.color, 3))
        walls.setIndex(s.index)
        const mesh = new THREE.Mesh(walls, paints[name])
        mesh.castShadow = mesh.receiveShadow = true
        chunk.add(mesh)
      }
      if (signs.position.length) {
        const quads = new THREE.BufferGeometry()
        quads.setAttribute('position', new THREE.Float32BufferAttribute(signs.position, 3))
        quads.setAttribute('uv', new THREE.Float32BufferAttribute(signs.uv, 2))
        chunk.add(new THREE.Mesh(quads, signMaterial))
      }
      if (extras.length) chunk.add(...extras)
      chunk.add(small)
      yield { x, z, group: chunk, small }
    }
  }

  private addMatrix(material: MaterialName, shape: Shape, matrix: THREE.Matrix4, color: number) {
    if (this.pretending) return null
    const { pieces } = this.chunkAt(matrix.elements[12], matrix.elements[14])
    const e = matrix.elements
    const size = TWO_WHEELS.test(shape) ? 9 : Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]))
    const key = `${material} ${shape} ${size < SMALL ? 'small' : 'big'}`
    const list = pieces.get(key)
    const piece: Piece = { matrix, color: new THREE.Color(color), drawn: null }
    if (list) list.push(piece)
    else pieces.set(key, [piece])
    return piece
  }

  private surface(name: SurfaceName, x: number, z: number) {
    const { surfaces } = this.chunkAt(x, z)
    let surface = surfaces.get(name)
    if (!surface) {
      surface = { position: [], normal: [], uv: [], color: [], index: [] }
      surfaces.set(name, surface)
    }
    return surface
  }

  private chunkAt(x: number, z: number) {
    const cx = Math.floor(x / CHUNK)
    const cz = Math.floor(z / CHUNK)
    const key = `${cx},${cz}`
    let chunk = this.chunks.get(key)
    if (!chunk) {
      chunk = { x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK, pieces: new Map(), surfaces: new Map(), signs: { position: [], uv: [] }, extras: [] }
      this.chunks.set(key, chunk)
    }
    return chunk
  }
}
