import * as THREE from 'three'
import { loadModel } from './models.ts'

export type Kind = 'dog' | 'cow'
const MODEL: Record<Kind, string> = { dog: 'Dog_Beagle_01', cow: 'Cow_Brown_01' }

/** One bone, its resting turn, and the model's sideways, up and forward directions as this bone sees them. */
type Joint = { bone: THREE.Object3D; rest: THREE.Quaternion; side: THREE.Vector3; up: THREE.Vector3 }

/** A cow or a dog. The library has no walking animation for them, so the legs are moved here. */
export class Beast {
  readonly body: THREE.Group
  private readonly joints = new Map<string, Joint>()
  private bow = 0
  private readonly turn = new THREE.Quaternion()

  constructor(body: THREE.Group) {
    this.body = body
    body.updateMatrixWorld(true)
    body.traverse((bone) => {
      const name = bone.name.replace(/^[^_]*_/, '') // cow_L_Thigh becomes L_Thigh.
      if (bone.name.startsWith('Bip01') || !bone.parent) return
      const back = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert()
      this.joints.set(name, {
        bone, rest: bone.quaternion.clone(),
        side: new THREE.Vector3(1, 0, 0).applyQuaternion(back), up: new THREE.Vector3(0, 1, 0).applyQuaternion(back),
      })
    })
  }

  /** stride grows with every metre walked. pace goes from 0, standing, to 1, walking. */
  pose(stride: number, pace: number, grazing: boolean, clock: number, dt: number) {
    // Opposite corners move together.
    for (const [name, phase, bend] of [['L_Thigh', 0, 'L_Calf'], ['R_Thigh', Math.PI, 'R_Calf'], ['L_UpperArm', Math.PI, 'L_Forearm'], ['R_UpperArm', 0, 'R_Forearm']] as const) {
      this.bend(name, Math.sin(stride + phase) * 0.38 * pace)
      const lift = Math.max(0, Math.cos(stride + phase)) * 0.5 * pace
      this.bend(bend, name.endsWith('Arm') ? -lift : lift)
    }
    this.bow += ((grazing ? 1 : 0) - this.bow) * Math.min(1, 2 * dt)
    const nod = Math.sin(stride * 2) * 0.03 * pace + Math.sin(clock * 3.4) * 0.015
    const look = Math.sin(clock * 0.5) * 0.14 * (1 - this.bow)
    for (const name of ['Neck', 'Neck1', 'Neck2']) this.bend(name, -this.bow * 0.3 + nod, look)
    this.bend('Head', this.bow * 0.25 + nod, look)
    const wag = Math.sin(clock * 5) * 0.12
    for (const name of ['Tail', 'Tail1', 'Tail2']) this.bend(name, 0.03, wag)
  }

  private bend(name: string, down: number, sideways = 0) {
    const joint = this.joints.get(name)
    if (!joint) return
    joint.bone.quaternion.copy(joint.rest).premultiply(this.turn.setFromAxisAngle(joint.side, down))
    if (sideways) joint.bone.quaternion.premultiply(this.turn.setFromAxisAngle(joint.up, sideways))
  }
}

export async function loadBeast(kind: Kind) {
  const { body, near, far } = await loadModel(MODEL[kind])
  near.castShadow = far.castShadow = true
  if (kind === 'dog') body.scale.multiplyScalar(1.15)
  return new Beast(body)
}
