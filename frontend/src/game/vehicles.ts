import * as THREE from 'three'
import type { VehicleKind } from './driving.ts'
import { makeSign } from './signs.ts'

/** A vehicle's body. wheels spin while driving, and steering turns the front ones. */
export type VehicleModel = { root: THREE.Group; body: THREE.Group; wheels: THREE.Object3D[]; front: THREE.Object3D[] }

const DARK = 0x2f2a35
const paint = (color: number) => new THREE.MeshLambertMaterial({ color, flatShading: true })

/** Every model faces north (-z) and stands on y = 0. */
export function makeVehicle(kind: VehicleKind): VehicleModel {
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)
  const model: VehicleModel = { root, body, wheels: [], front: [] }

  const box = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, tilt = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paint(color))
    mesh.position.set(x, y, z)
    mesh.rotation.x = tilt
    body.add(mesh)
    return mesh
  }
  const glow = (x: number, y: number, z: number, size: number, color: number) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshBasicMaterial({ color }))
    mesh.position.set(x, y, z)
    body.add(mesh)
  }
  const wheel = (x: number, z: number, radius: number, width: number, steers: boolean) => {
    const spin = new THREE.Group()
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 14).rotateZ(Math.PI / 2), paint(DARK))
    const hub = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, radius * 0.9, radius * 0.35), paint(0xd8d2c8))
    spin.add(tyre, hub)
    const holder = new THREE.Group()
    holder.position.set(x, radius, z)
    holder.add(spin)
    root.add(holder)
    model.wheels.push(spin)
    if (steers) model.front.push(holder)
  }
  const person = (x: number, y: number, z: number, shirt: number) => {
    box(x, y + 0.3, z, 0.46, 0.62, 0.3, shirt)
    box(x, y + 0.02, z - 0.25, 0.42, 0.2, 0.6, 0x3d4a6b)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), paint(0x9c6644))
    head.position.set(x, y + 0.82, z)
    body.add(head)
    return head
  }

  if (kind === 'auto') {
    box(0, 0.62, 0.35, 1.45, 0.62, 1.7, 0x2f7d4a)
    box(0, 0.68, -0.85, 0.95, 0.7, 0.75, 0x2f7d4a, -0.15)
    box(0, 0.95, 0.75, 1.3, 0.35, 0.5, 0x4a3326)
    box(0, 1.35, 1.12, 1.4, 0.95, 0.12, 0xf5c22e)
    box(0, 1.88, 0.12, 1.55, 0.18, 2.25, 0xf5c22e)
    box(0, 2, 0.15, 1.25, 0.12, 1.8, 0xf5c22e)
    for (const x of [-0.68, 0.68]) {
      box(x, 1.35, -0.85, 0.07, 0.95, 0.07, DARK, -0.18)
      box(x, 1.35, 0.3, 0.07, 0.95, 0.07, DARK)
    }
    person(0, 0.95, -0.15, 0xb98a52)
    glow(0, 0.95, -1.24, 0.13, 0xfff0b8)
    for (const x of [-0.6, 0.6]) glow(x, 0.75, 1.21, 0.08, 0xff5a3c)
    wheel(0, -1, 0.28, 0.16, true)
    for (const x of [-0.62, 0.62]) wheel(x, 0.75, 0.28, 0.16, false)
  } else if (kind === 'scooter') {
    box(0, 0.42, 0, 0.36, 0.12, 0.8, 0x2a9d9d)
    box(0, 0.66, 0.5, 0.44, 0.44, 0.8, 0x2a9d9d)
    box(0, 0.92, 0.42, 0.36, 0.1, 0.8, DARK)
    box(0, 0.8, -0.48, 0.42, 0.8, 0.12, 0x2a9d9d, -0.2)
    box(0, 1.2, -0.5, 0.72, 0.07, 0.07, DARK)
    const head = person(0, 0.98, 0.2, 0xe4693f)
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 6, 0, Math.PI * 2, 0, 1.8), paint(0xf4f0e6))
    helmet.position.copy(head.position)
    body.add(helmet)
    for (const x of [-0.27, 0.27]) box(x, 1.34, -0.13, 0.1, 0.1, 0.62, 0xe4693f, -0.25)
    glow(0, 1.08, -0.62, 0.11, 0xfff0b8)
    glow(0, 0.75, 0.93, 0.07, 0xff5a3c)
    wheel(0, -0.62, 0.27, 0.13, true)
    wheel(0, 0.6, 0.27, 0.13, false)
  } else {
    box(0, 1.15, 0, 2.6, 1.3, 9.8, 0x2f6fa8)
    box(0, 2.3, 0, 2.5, 1.1, 9.6, 0x4a5568)
    box(0, 3, 0, 2.6, 0.4, 9.8, 0xf4ead6)
    box(0, 1.85, 0, 2.64, 0.12, 9.84, 0xf4ead6)
    for (let z = -4.1; z <= 4.5; z += 1.4) for (const x of [-1.26, 1.26]) box(x, 2.3, z, 0.08, 1.1, 0.14, 0x2f6fa8)
    box(0, 2.25, -4.86, 2.3, 1.15, 0.08, 0xa9c7d6)
    const sign = makeSign('ನಗರ ಬಸ್', 'City Bus', 2, 0.5, '#20242c', '#ffc24d')
    sign.position.set(0, 3, -4.93)
    sign.rotation.y = Math.PI
    body.add(sign)
    const back = sign.clone()
    back.position.z = 4.93
    back.rotation.y = 0
    body.add(back)
    for (const x of [-1, 1]) {
      glow(x, 0.95, -4.92, 0.16, 0xfff0b8)
      glow(x, 1, 4.92, 0.12, 0xff5a3c)
      wheel(x * 1.12, -3.2, 0.5, 0.3, true)
      wheel(x * 1.12, 3, 0.5, 0.3, false)
    }
  }

  root.traverse((part) => {
    if (part instanceof THREE.Mesh && !(part.material instanceof THREE.MeshBasicMaterial)) {
      part.castShadow = true
      part.receiveShadow = true
    }
  })
  return model
}
