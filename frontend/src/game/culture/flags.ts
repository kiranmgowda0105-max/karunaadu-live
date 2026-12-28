import * as THREE from 'three'
import { CARDS, placeOn, type Unit } from '../kit/cards.ts'
import { partsIn, skinOf } from '../vehicles/parts.ts'
import { KERB } from '../world/plan.ts'
import { loadCloths } from './cloths.ts'
import { manyOf, place } from './reel.ts'

/** A string of small flags over a street: its middle, which way it goes across, and how wide the street is. */
export type Bunting = { x: number; y: number; z: number; turn: number; width: number }
type Copy = { x: number; z: number; matrix: THREE.Matrix4; start: number; pole: THREE.Matrix4 | null }

/** The wind comes from the west, so every flag flies about the same way. */
const WIND = 0.35
const UP = new THREE.Vector3(0, 1, 0)
/** How many buildings have a flag. A PG always does. */
const SHARE = 0.3

/** A number from 0 to 1 that is always the same for a place, so every player sees the same city. */
export function chance(x: number, z: number, salt: number) {
  const value = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453
  return value - Math.floor(value)
}

/** Kannada flags on roofs and poles, and strings of small ones over the streets. Only the nearest are drawn. */
export class Flags {
  readonly group = new THREE.Group()
  private readonly flags: Copy[] = []
  private readonly strings: Copy[] = []
  private readonly most: { flags: number; strings: number }
  private meshes: { flags: THREE.InstancedMesh; poles: THREE.InstancedMesh; strings: THREE.InstancedMesh; bamboo: THREE.InstancedMesh } | null = null

  constructor(high: boolean) {
    this.most = high ? { flags: 60, strings: 24 } : { flags: 22, strings: 10 }
    void this.load()
  }

  private async load() {
    try {
      const [{ flag, bunting }, parts] = await Promise.all([loadCloths(), partsIn('culture')])
      const { flags, strings } = this.most
      const wood = (name: string, room: number) => {
        const mesh = manyOf(parts.get(`poles:${name}:far`)!, skinOf(0xffffff), room)
        mesh.castShadow = true
        return mesh
      }
      this.meshes = { flags: manyOf(flag.shape, flag.material, flags), strings: manyOf(bunting.shape, bunting.material, strings), poles: wood('roof', flags), bamboo: wood('street', strings * 2) }
      this.group.add(...Object.values(this.meshes))
    } catch (problem) {
      console.warn('The flags could not be loaded.', problem)
    }
  }

  add(unit: Unit) {
    const { spots, set, h } = CARDS[unit.card]
    if (!spots || set === 'landmark') return
    const always = set === 'street' || unit.card.startsWith('pg-')
    if (!always && chance(unit.x, unit.z, 1) > SHARE) return
    const spot = spots.filter(({ kind }) => kind === 'flag').sort((a, b) => b.y - a.y)[0]
    if (!spot) return
    const [x, z] = placeOn(unit, spot.x, spot.z)
    const y = KERB - 0.02 + spot.y * unit.scale[1]
    // On a tall building a flag must be bigger to be seen.
    const size = set === 'street' ? 1.15 : Math.min(1.7, 1 + h / 28)
    const turn = WIND + (chance(x, z, 2) - 0.5) * 0.5
    const top = set === 'street' ? -1.02 : 2.02
    this.flags.push({
      x, z, start: chance(x, z, 3),
      matrix: matrixOf(x, y + top * size, z, turn, size, size, size),
      pole: set === 'street' ? null : matrixOf(x, y, z, unit.turn, size, size, size),
    })
  }

  hang({ x, y, z, turn, width }: Bunting) {
    this.strings.push({ x, z, matrix: matrixOf(x, y, z, turn, width, 1, 1), start: chance(x, z, 4), pole: null })
  }

  /** Draws the ones around this place. */
  show(x: number, z: number, view: number) {
    if (!this.meshes) return
    const near = (list: Copy[], most: number, reach: number) =>
      list.map((copy) => ({ copy, far: Math.hypot(copy.x - x, copy.z - z) })).filter(({ far }) => far < reach).sort((a, b) => a.far - b.far).slice(0, most).map(({ copy }) => copy)
    const flags = near(this.flags, this.most.flags, view)
    place(this.meshes.flags, flags)
    place(this.meshes.poles, flags.flatMap(({ pole }) => (pole ? [{ matrix: pole }] : [])))
    const strings = near(this.strings, this.most.strings, view * 0.6)
    place(this.meshes.strings, strings)
    place(this.meshes.bamboo, strings.flatMap(({ matrix }) => [-0.5, 0.5].map((side) => {
      const foot = new THREE.Vector3(side, 0, 0).applyMatrix4(matrix)
      return { matrix: matrixOf(foot.x, KERB, foot.z, 0, 1, (foot.y - KERB + 0.12) / 6.5, 1) }
    })))
  }
}

function matrixOf(x: number, y: number, z: number, turn: number, w: number, h: number, d: number) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(w, h, d))
}
