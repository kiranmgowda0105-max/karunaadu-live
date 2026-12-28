import * as THREE from 'three'
import { CARDS, placeOn, type Unit } from '../kit/cards.ts'
import { PEOPLE } from '../people/looks.ts'
import { bend, loadModel, loadMotions, turnBy } from '../people/models.ts'
import { KERB } from '../world/plan.ts'
import { chance } from './flags.ts'
import { manyOf, place, playReel, ReelMaker } from './reel.ts'

// The people on the balconies and roofs. They are the same people as on the street, with the same recorded motions.
// But they never walk, so each motion is worked out once and kept as a reel. Then sixty of them cost less than one walker.

/** Who does what. lean means both hands on the railing. The first four are used on phones too, because the street already loads them. */
const KINDS: { name: string; motion: string; lean?: boolean }[] = [
  { name: 'Basavaraj', motion: 'idle_breathe', lean: true },
  { name: 'Kavya', motion: 'cell_phone' },
  { name: 'Savitri', motion: 'wave' },
  { name: 'Rahul', motion: 'drink_idle' },
  { name: 'Lakshmi', motion: 'idle_neutral', lean: true },
  { name: 'Arjun', motion: 'cell_phone' },
  { name: 'Deepa', motion: 'idle_breathe', lean: true },
  { name: 'Nikhil', motion: 'gestic_talk_relaxed' },
  { name: 'Kamalamma', motion: 'drink_idle' },
  { name: 'Ramaiah', motion: 'gestic_listen', lean: true },
]
/** How many of the places have someone. Everywhere at once would look like a stadium. */
const SHARE = 0.38
/** Pictures a second in the reel. The graphics card fills in what is between. */
const RATE = 10
const LONGEST = 64
/** Both hands lie here, seen from the feet, in metres. */
const RAIL = { x: 0.24, y: 1.06, z: -0.4 }

type Resident = { x: number; z: number; kind: number; start: number; matrix: THREE.Matrix4 }
type Body = { shape: THREE.BufferGeometry; material: THREE.Material }
/** Kept after a change of quality, so nobody has to be worked out twice. */
const bodies = new Map<number, Promise<Body>>()

const nextPicture = () => new Promise<void>((done) => setTimeout(done, 16))

async function makeBody({ name, motion, lean }: (typeof KINDS)[number]): Promise<Body> {
  const { look } = PEOPLE.find((each) => each.name === name)!
  const [{ body, near, far }, clips] = await Promise.all([loadModel(look.model), loadMotions(look.female === true)])
  const clip = clips.find((each) => each.name.startsWith(motion))!
  const mixer = new THREE.AnimationMixer(body)
  mixer.clipAction(clip).play()
  const pictures = Math.min(LONGEST, Math.max(8, Math.round(clip.duration * RATE)))
  const from = far.geometry
  const { count } = from.getAttribute('position')
  const [place, way, weights, joints] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 4), new Uint8Array(count * 4)]
  const [position, normal, skinWeight, skinIndex] = ['position', 'normal', 'skinWeight', 'skinIndex'].map((lane) => from.getAttribute(lane))
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) [place[i * 3 + k], way[i * 3 + k]] = [position.getComponent(i, k), normal.getComponent(i, k)]
    for (let k = 0; k < 4; k++) [weights[i * 4 + k], joints[i * 4 + k]] = [skinWeight.getComponent(i, k), skinIndex.getComponent(i, k)]
  }
  const bone = (part: string) => body.getObjectByName(part) ?? body.getObjectByName(part.replaceAll('_', ' '))!
  const { bones, boneInverses } = near.skeleton
  const maker = new ReelMaker(count, pictures, pictures / clip.duration)
  const poses = bones.map(() => new THREE.Matrix4())
  for (let picture = 0; picture < pictures; picture++) {
    mixer.setTime((picture / pictures) * clip.duration)
    body.updateMatrixWorld(true)
    if (lean) {
      const X = new THREE.Vector3(1, 0, 0)
      turnBy(bone('Bip01_Spine'), new THREE.Quaternion().setFromAxisAngle(X, -0.24))
      turnBy(bone('Bip01_Neck'), new THREE.Quaternion().setFromAxisAngle(X, 0.12))
      for (const [side, sign] of [['L', -1], ['R', 1]] as const) {
        const [upper, lower, palm] = ['UpperArm', 'Forearm', 'Hand'].map((part) => bone(`Bip01_${side}_${part}`))
        bend(upper, lower, palm, new THREE.Vector3(sign * RAIL.x, RAIL.y, RAIL.z), new THREE.Vector3(sign, -0.5, 0.7))
      }
    }
    poses.forEach((pose, i) => pose.multiplyMatrices(bones[i].matrixWorld, boneInverses[i]).multiply(far.bindMatrix))
    for (let i = 0; i < count; i++) {
      const [x, y, z, u, v, w] = [place[i * 3], place[i * 3 + 1], place[i * 3 + 2], way[i * 3], way[i * 3 + 1], way[i * 3 + 2]]
      let [px, py, pz, nx, ny, nz] = [0, 0, 0, 0, 0, 0]
      for (let k = 0; k < 4; k++) {
        const share = weights[i * 4 + k]
        if (!share) continue
        const e = poses[joints[i * 4 + k]].elements
        px += share * (e[0] * x + e[4] * y + e[8] * z + e[12])
        py += share * (e[1] * x + e[5] * y + e[9] * z + e[13])
        pz += share * (e[2] * x + e[6] * y + e[10] * z + e[14])
        nx += share * (e[0] * u + e[4] * v + e[8] * w)
        ny += share * (e[1] * u + e[5] * v + e[9] * w)
        nz += share * (e[2] * u + e[6] * v + e[10] * w)
      }
      const length = Math.hypot(nx, ny, nz) || 1
      maker.set(picture, i, px, py, pz, nx / length, ny / length, nz / length)
    }
    // A little in every picture of the game, so nothing stops.
    if (picture % 3 === 2) await nextPicture()
  }
  mixer.stopAllAction()
  const shape = new THREE.BufferGeometry().setIndex(from.index)
  shape.setAttribute('position', new THREE.BufferAttribute(place, 3))
  shape.setAttribute('uv', from.getAttribute('uv'))
  shape.userData.shared = true
  const { map } = near.material as THREE.MeshStandardMaterial
  return { shape, material: playReel(new THREE.MeshLambertMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide }), maker.done()) }
}

export class Residents {
  readonly group = new THREE.Group()
  private readonly all: Resident[] = []
  private readonly kinds: number
  private readonly most: number
  private readonly reach: number
  private readonly meshes = new Map<number, THREE.InstancedMesh>()
  private gone = false

  constructor(high: boolean) {
    ;[this.kinds, this.most, this.reach] = high ? [KINDS.length, 46, 85] : [4, 12, 48]
    void this.load()
  }

  /** One after the other, once the city and the people on the street are there. */
  private async load() {
    await new Promise((done) => setTimeout(done, 6500))
    for (let kind = 0; kind < this.kinds && !this.gone; kind++) {
      try {
        if (!bodies.has(kind)) bodies.set(kind, makeBody(KINDS[kind]))
        const { shape, material } = await bodies.get(kind)!
        const mesh = manyOf(shape, material, this.most)
        mesh.receiveShadow = true
        this.meshes.set(kind, mesh)
        this.group.add(mesh)
      } catch (problem) {
        bodies.delete(kind)
        console.warn('Someone on a balcony could not be loaded.', problem)
      }
    }
  }

  stop() {
    this.gone = true
  }

  add(unit: Unit) {
    const { spots, set } = CARDS[unit.card]
    if (!spots || set === 'landmark') return
    const [c, s] = [Math.cos(unit.turn), Math.sin(unit.turn)]
    for (const spot of spots) {
      if (spot.kind === 'flag') continue
      const [x, z] = placeOn(unit, spot.x, spot.z)
      if (chance(x + spot.y, z, 5) > SHARE) continue
      const kind = Math.floor(chance(x, z + spot.y, 6) * this.kinds)
      const { look } = PEOPLE.find(({ name }) => name === KINDS[kind].name)!
      // People face -z, and a balcony looks to +z. A few look a little to the side.
      const turn = Math.atan2(Math.sin(spot.turn) * c + Math.cos(spot.turn) * s, Math.cos(spot.turn) * c - Math.sin(spot.turn) * s) + Math.PI + (KINDS[kind].lean ? 0 : (chance(x, z, 7) - 0.5) * 1.2)
      const size = look.height ?? 1
      this.all.push({ x, z, kind, start: chance(x, z, 8), matrix: new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(size, size, size)).setPosition(x, KERB - 0.02 + spot.y * unit.scale[1], z) })
    }
  }

  show(x: number, z: number) {
    const near = this.all.map((one) => ({ one, far: Math.hypot(one.x - x, one.z - z) })).filter(({ far }) => far < this.reach).sort((a, b) => a.far - b.far).slice(0, this.most)
    for (const [kind, mesh] of this.meshes) place(mesh, near.flatMap(({ one }) => (one.kind === kind ? [one] : [])))
  }
}
