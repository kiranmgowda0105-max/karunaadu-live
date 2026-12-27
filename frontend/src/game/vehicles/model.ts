import * as THREE from 'three'
import { ModelBuilder } from '../modelBuilder.ts'
import type { Look } from '../people/looks.ts'
import { loadSeated } from '../people/models.ts'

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

export type Rider = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
type Seat = { reach?: boolean; helmet?: boolean; /** Traffic uses a simpler body. */ simple?: boolean }

/** Someone sitting with their hands on the handlebar. y is the top of the seat. The body appears once it is loaded. */
export function seatedPerson(y: number, z: number, look: Look, { reach = true, helmet = false, simple = false }: Seat = {}): Rider {
  const material = new THREE.MeshStandardMaterial({ alphaTest: 0.4, roughness: 0.86, side: THREE.DoubleSide })
  const rider: Rider = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]), material)
  rider.position.set(0, y + 0.1, z)
  rider.castShadow = true
  if (helmet) {
    const shell = new ModelBuilder().add(new THREE.SphereGeometry(0.155, 16, 10, 0, Math.PI * 2, 0, 1.9).scale(0.92, 1, 1.1), 0, 0, 0, 0xe8e4da, { rx: 0.25 }).build()
    shell.name = 'helmet'
    rider.add(shell)
  }
  rider.userData.seat = { reach, simple }
  setRider(rider, look)
  return rider
}

/** Changes who sits there. Copies of the vehicle share the shape, so they change too. */
export function setRider(person: THREE.Object3D, look: Look) {
  if (!person.userData.seat) return
  const rider = person as Rider
  const { reach, simple } = rider.userData.seat as Seat
  rider.userData.model = look.model
  loadSeated(look.model, look.female === true, reach === true).then(({ near, far, map, crown }) => {
    if (rider.userData.model !== look.model) return // Changed again while loading.
    const shape = simple ? far : near
    for (const name of ['position', 'normal', 'uv']) rider.geometry.setAttribute(name, shape.getAttribute(name))
    rider.geometry.setIndex(shape.index)
    rider.geometry.computeBoundingSphere()
    rider.material.map = map
    rider.material.needsUpdate = true
    const helmet = rider.getObjectByName('helmet') as THREE.Mesh | undefined
    if (!helmet) return
    // Move the shape, not the object, so copies follow.
    const [to, was] = [new THREE.Vector3(crown.x, crown.y + 0.1, crown.z - 0.02), (rider.userData.crown as THREE.Vector3 | undefined) ?? new THREE.Vector3()]
    helmet.geometry.translate(to.x - was.x, to.y - was.y, to.z - was.z)
    rider.userData.crown = to
  }).catch((problem) => console.warn('A rider could not be loaded.', problem))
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
