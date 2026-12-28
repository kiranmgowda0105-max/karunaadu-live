import * as THREE from 'three'
import { ModelBuilder } from '../modelBuilder.ts'
import type { Look } from '../people/looks.ts'
import { loadSeated, type Feet } from '../people/models.ts'

/** Every vehicle model faces north (-z) and stands on y = 0. */
export type VehicleModel = {
  root: THREE.Group
  /** Everything, with the wheels. A bike leans over with it. */
  tilt: THREE.Group
  /** Everything above the springs. It dips and bounces while the wheels stay on the road. */
  body: THREE.Group
  /** Roll while driving. */
  wheels: THREE.Object3D[]
  /** Turn with the steering: the front wheels of a car, or the whole handlebar of a bike. */
  front: THREE.Object3D[]
  /** The person driving. Hidden when the vehicle is parked. */
  rider: THREE.Object3D
  /** The bright brake light. Hidden when it is off. */
  brake: THREE.Object3D
  /** The side stand of a bike. Folded away while riding. */
  stand: THREE.Object3D | null
  wheelRadius: number
}

export type Rider = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
type Seat = { reach?: boolean; /** Where the feet stand, seen from the hips. */ feet?: Feet; helmet?: boolean; /** Traffic uses a simpler body. */ simple?: boolean }

/** Someone sitting with their hands on the handlebar. y is the top of the seat. The body appears once it is loaded. */
export function seatedPerson(y: number, z: number, look: Look, { reach = true, helmet = false, simple = false, feet }: Seat = {}): Rider {
  const material = new THREE.MeshStandardMaterial({ alphaTest: 0.4, roughness: 0.86, side: THREE.DoubleSide })
  const rider: Rider = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]), material)
  rider.position.set(0, y + 0.1, z)
  rider.castShadow = true
  if (helmet) {
    const shell = new ModelBuilder().add(new THREE.SphereGeometry(0.155, 16, 10, 0, Math.PI * 2, 0, 1.9).scale(0.92, 1, 1.1), 0, 0, 0, 0xe8e4da, { rx: 0.25 }).build()
    shell.name = 'helmet'
    rider.add(shell)
  }
  rider.userData.seat = { reach, simple, feet }
  setRider(rider, look)
  return rider
}

/** Changes who sits there. Copies of the vehicle share the shape, so they change too. */
export function setRider(person: THREE.Object3D, look: Look) {
  if (!person.userData.seat) return
  const rider = person as Rider
  const { reach, simple, feet } = rider.userData.seat as Seat
  rider.userData.model = look.model
  loadSeated(look.model, look.female === true, reach === true, feet).then(({ near, far, map, crown }) => {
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
