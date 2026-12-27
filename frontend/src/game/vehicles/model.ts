import * as THREE from 'three'
import { ModelBuilder } from '../modelBuilder.ts'

/** Every vehicle model faces north (-z) and stands on y = 0. */
export type VehicleModel = {
  root: THREE.Group
  /** Leans and dips. The wheels are not in it, so they stay on the road. */
  body: THREE.Group
  /** Spin while driving. */
  wheels: THREE.Object3D[]
  /** Turn with the steering. */
  front: THREE.Object3D[]
  /** The person driving. Hidden when the vehicle is parked. */
  rider: THREE.Object3D
  wheelRadius: number
}

export const DARK = 0x2a2730
export const CHROME = 0xcfc9c0

export function startModel(rider: THREE.Object3D, wheelRadius: number): VehicleModel {
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)
  body.add(rider)
  return { root, body, wheels: [], front: [], rider, wheelRadius }
}

export function addWheel(model: VehicleModel, x: number, z: number, width: number, steers: boolean) {
  const r = model.wheelRadius
  const sideways = { rz: Math.PI / 2 }
  const spinning = new ModelBuilder()
    .rod(0, 0, 0, r, width, DARK, sideways, 18)
    .rod(0, 0, 0, r * 0.62, width + 0.02, CHROME, sideways, 12)
    .rod(0, 0, 0, r * 0.22, width + 0.05, DARK, sideways)
    .box(0, 0, 0, width + 0.03, r * 1.15, r * 0.16, DARK)
    .build()
  const holder = new THREE.Group()
  holder.position.set(x, r, z)
  holder.add(spinning)
  model.root.add(holder)
  model.wheels.push(spinning)
  if (steers) model.front.push(holder)
}

/** Someone sitting with their hands on the handlebar. y is the top of the seat. */
export function seatedPerson(y: number, z: number, shirt: number, helmet = false) {
  const skin = 0x8d5a3b
  const person = new ModelBuilder()
    .rounded(0, y + 0.3, z, 0.42, 0.6, 0.26, shirt, 0.1)
    .ball(0, y + 0.78, z - 0.02, 0.15, skin)
    .rod(0, y + 0.62, z, 0.06, 0.12, skin)
  for (const x of [-0.13, 0.13]) {
    person.rounded(x, y + 0.03, z - 0.24, 0.17, 0.17, 0.52, 0x3b4766, 0.06)
    person.rounded(x, y - 0.2, z - 0.46, 0.14, 0.44, 0.15, 0x3b4766, 0.05)
    person.rounded(x * 1.9, y + 0.36, z - 0.22, 0.1, 0.1, 0.52, shirt, 0.04, { rx: -0.35 })
  }
  if (helmet) person.add(new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, 1.9), 0, y + 0.8, z, 0xf0ebe0)
  else person.add(new THREE.SphereGeometry(0.162, 12, 6, 0, Math.PI * 2, 0, 1.4), 0, y + 0.8, z + 0.01, 0x231b1c, { rx: 0.35 })
  return person.build()
}

/** A made-up number plate. District 00 does not exist, so it can't be anyone's real number. */
export function numberPlate(text: string, yellow: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 32
  const pen = canvas.getContext('2d')!
  pen.fillStyle = yellow ? '#f2c230' : '#f5f2ea'
  pen.fillRect(0, 0, 128, 32)
  pen.fillStyle = '#1d1a20'
  pen.font = 'bold 19px sans-serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText(text, 64, 17)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.115), new THREE.MeshBasicMaterial({ map, color: 0xd8c8c0 }))
}
