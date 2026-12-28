import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { MANY_SHADOWS } from '../world/kit.ts'
import { KERB } from '../world/plan.ts'
import { CARDS, type Unit } from './cards.ts'
import { makeSkin } from './skin.ts'

// The same model stands in many places, so the graphics card gets it once, with a list of places (instancing).
// Close by it draws the full model, further away a simple one, and nothing behind your back.

type Version = 'near' | 'far'
type Place = { x: number; y: number; z: number; r: number; matrix: Float32Array; colors: Uint8Array }
type Pile = { places: Place[]; meshes: Partial<Record<Version, THREE.InstancedMesh>>; shown: Record<Version, number> }

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const files = new Map<string, Promise<Map<string, THREE.BufferGeometry>>>()

/** One file of models. It stays in memory, so changing the quality doesn't download it again. */
function shapesIn(file: string) {
  let found = files.get(file)
  if (!found) {
    found = loader.loadAsync(`/models/city/${file}.glb`).then(({ scene }) => {
      const shapes = new Map<string, THREE.BufferGeometry>()
      scene.traverse((part) => {
        if (part instanceof THREE.Mesh) shapes.set((part.userData.name as string | undefined) ?? part.name, part.geometry as THREE.BufferGeometry)
      })
      return shapes
    })
    files.set(file, found)
    found.catch(() => files.delete(file)) // Try again next time.
  }
  return found
}

function blockFor(name: string) {
  const { w, h, d } = CARDS[name]
  const block = new THREE.BoxGeometry(w * 0.84, h * 0.9, d * 0.8).translate(0, h * 0.45, -d * 0.08).scale(CARDS[name].grain, CARDS[name].grain, CARDS[name].grain)
  const count = block.attributes.position.count
  block.setAttribute('_paint', new THREE.BufferAttribute(new Uint8Array(count * 4).fill(255), 4, true))
  block.setAttribute('_kind', new THREE.BufferAttribute(new Uint8Array(count * 4).map((_, i) => (i % 4 === 1 ? 1 : 0)), 4))
  return block
}

const LANES = ['wallColor', 'trimColor', 'accentColor'] as const
/** The file of a landmark is fetched when you are this close to where you could see it. */
const AHEAD = 120
const frustum = new THREE.Frustum()
const eye = new THREE.Matrix4()
const ball = new THREE.Sphere()

export class Repeats {
  readonly group = new THREE.Group()
  private readonly skin: THREE.Material
  private readonly piles = new Map<string, Pile>()
  /** The full model is drawn up to here. */
  private readonly nearReach: number
  private readonly shadowReach: number
  private readonly streetReach: number
  private readonly asked = new Set<string>()
  onNew: (part: THREE.Object3D) => void = () => {}

  constructor(high: boolean) {
    this.skin = makeSkin(high)
    this.nearReach = high ? 62 : 24
    this.shadowReach = high ? 95 : 45
    this.streetReach = high ? 130 : 80
  }

  add(unit: Unit) {
    const card = CARDS[unit.card]
    const [sx, sy, sz] = unit.scale
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(unit.x, KERB - 0.02, unit.z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), unit.turn),
      new THREE.Vector3(sx / card.grain, sy / card.grain, sz / card.grain),
    )
    const colors = new Uint8Array(12)
    card.looks[unit.look].forEach((color, i) => {
      const value = Number.parseInt(color.slice(1), 16)
      colors.set([value >> 16, (value >> 8) & 255, value & 255, 255], i * 4)
    })
    const pile = this.piles.get(unit.card) ?? { places: [], meshes: {}, shown: { near: -1, far: -1 } }
    this.piles.set(unit.card, pile)
    pile.places.push({ x: unit.x, y: (card.h * sy) / 2, z: unit.z, r: Math.hypot(card.w * sx, card.h * sy, card.d * sz) / 2, matrix: new Float32Array(matrix.elements), colors })
  }

  /** Downloads the shapes that were added. Landmarks have their own file. */
  async load(file: string, names: string[]) {
    if (this.asked.has(file)) return
    this.asked.add(file)
    try {
      const shapes = await shapesIn(file)
      for (const name of names) if (!this.piles.has(name)) this.piles.set(name, { places: [], meshes: {}, shown: { near: -1, far: -1 } })
      for (const [key, shape] of shapes) {
        const [name, version] = key.split(':') as [string, Version]
        const pile = this.piles.get(name)
        if (pile) pile.meshes[version] = this.mesh(shape, CARDS[name].set === 'landmark' ? 2 : 24)
      }
      for (const { meshes } of this.piles.values()) for (const mesh of Object.values(meshes)) if (mesh.parent !== this.group) this.group.add(mesh)
      this.onNew(this.group)
    } catch {
      console.warn(`The buildings in ${file} could not be loaded.`)
      // Plain blocks are better than an empty city.
      for (const name of names) {
        const pile = this.piles.get(name) ?? { places: [], meshes: {}, shown: { near: -1, far: -1 } }
        this.piles.set(name, pile)
        for (const version of ['near', 'far'] as const) this.group.add((pile.meshes[version] = this.mesh(blockFor(name), 24)))
      }
    }
  }

  private mesh(shape: THREE.BufferGeometry, room: number) {
    const geometry = new THREE.BufferGeometry()
    geometry.setIndex(shape.index)
    for (const [name, lane] of Object.entries(shape.attributes)) geometry.setAttribute(name, lane)
    for (const lane of LANES) geometry.setAttribute(lane, new THREE.InstancedBufferAttribute(new Uint8Array(room * 4), 4, true).setUsage(THREE.DynamicDrawUsage))
    const mesh = new THREE.InstancedMesh(geometry, this.skin, room)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.count = 0
    mesh.visible = false
    mesh.frustumCulled = false // We choose the visible ones ourselves.
    mesh.castShadow = mesh.receiveShadow = true
    mesh.customDepthMaterial = MANY_SHADOWS
    mesh.matrixAutoUpdate = false
    return mesh
  }

  /** Chooses what is drawn from here. Costs almost nothing when the choice is the same as before. */
  show(camera: THREE.PerspectiveCamera, x: number, z: number, view: number) {
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(eye.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const [name, pile] of this.piles) {
      const { set } = CARDS[name]
      if (set === 'landmark' && !this.asked.has(name) && pile.places.some((place) => Math.hypot(place.x - x, place.z - z) - place.r < view + AHEAD)) void this.load(name, [name])
      const reach = set === 'street' ? Math.min(view, this.streetReach) : view
      const chosen: Record<Version, Place[]> = { near: [], far: [] }
      const code: Record<Version, number> = { near: 7, far: 7 }
      pile.places.forEach((place, i) => {
        const gap = Math.hypot(place.x - x, place.z - z) - place.r
        if (gap > reach) return
        // Things outside the picture still throw shadows into it.
        if (gap > this.shadowReach) {
          ball.center.set(place.x, place.y, place.z)
          ball.radius = place.r
          if (!frustum.intersectsSphere(ball)) return
        }
        const version = gap < this.nearReach ? 'near' : 'far'
        chosen[version].push(place)
        code[version] = (code[version] * 31 + i + 1) | 0
      })
      for (const version of ['near', 'far'] as const) {
        const list = chosen[version]
        let mesh = pile.meshes[version]
        if (!mesh || code[version] === pile.shown[version]) continue
        pile.shown[version] = code[version]
        if (list.length > mesh.instanceMatrix.count) {
          const bigger = this.mesh(mesh.geometry, Math.ceil(list.length * 1.5))
          this.group.remove(mesh)
          mesh.dispose()
          this.group.add(bigger)
          pile.meshes[version] = mesh = bigger
        }
        list.forEach((place, i) => {
          mesh.instanceMatrix.array.set(place.matrix, i * 16)
          LANES.forEach((lane, k) => (mesh.geometry.getAttribute(lane).array as Uint8Array).set(place.colors.subarray(k * 4, k * 4 + 4), i * 4))
        })
        mesh.count = list.length
        mesh.visible = list.length > 0
        mesh.instanceMatrix.needsUpdate = true
        for (const lane of LANES) mesh.geometry.getAttribute(lane).needsUpdate = true
      }
    }
  }
}
