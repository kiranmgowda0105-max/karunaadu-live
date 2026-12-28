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
  /** The indicators, and the white lamps for driving backwards. Hidden when they are off. */
  left: THREE.Object3D[]
  right: THREE.Object3D[]
  reverse: THREE.Object3D | null
  /** The pedals of the bicycle. */
  crank: THREE.Object3D | null
  /** The side stand of a bike. Folded away while riding. */
  stand: THREE.Object3D | null
  wheelRadius: number
}

export type Rider = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
type Seat = { reach?: boolean; /** Pedals a bicycle. */ pedals?: boolean; /** Where the feet stand, seen from the hips. */ feet?: Feet; helmet?: boolean; /** Traffic uses a simpler body. */ simple?: boolean }

/** Someone sitting with their hands on the handlebar. y is the top of the seat. The body appears once it is loaded. */
export function seatedPerson(y: number, z: number, look: Look, { reach = true, helmet = false, simple = false, feet, pedals = false }: Seat = {}): Rider {
  const material = new THREE.MeshStandardMaterial({ alphaTest: 0.4, roughness: 0.86, side: THREE.DoubleSide })
  const shapes = Array.from({ length: pedals ? POSE_COUNT : 1 }, () => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]))
  if (pedals) for (const shape of shapes) POSES.set(shape, shapes)
  const rider: Rider = new THREE.Mesh(shapes[0], material)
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

/** The same rider with the legs in the next positions, for the bicycle. Copies share the shapes, so one list is enough. */
const POSES = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry[]>()
const POSE_COUNT = 16
/** Where the pedals turn, and how long the crank is, seen from the hips. */
const CRANK = { y: -0.66, z: -0.125, length: 0.16, start: Math.atan2(0.125, 0.1) }

/** Both ankles when the crank has turned this far. The feet are always on opposite sides. */
function feetAt(turn: number): Feet {
  const angle = CRANK.start - turn
  const [down, ahead] = [Math.cos(angle) * CRANK.length, Math.sin(angle) * CRANK.length]
  // An ankle is above and a little behind its pedal.
  return [[-0.13, CRANK.y + down + 0.11, CRANK.z + ahead + 0.06], [0.13, CRANK.y - down + 0.11, CRANK.z - ahead + 0.06]]
}

/** Moves the legs with the crank. turn is how far it has turned, in radians. */
export function pedalTo(rider: THREE.Object3D, turn: number) {
  if (!(rider instanceof THREE.Mesh)) return
  const poses = POSES.get(rider.geometry as THREE.BufferGeometry)
  if (poses) rider.geometry = poses[((Math.round((turn / (Math.PI * 2)) * POSE_COUNT) % POSE_COUNT) + POSE_COUNT) % POSE_COUNT]
}

/** Changes who sits there. Copies of the vehicle share the shape, so they change too. */
export function setRider(person: THREE.Object3D, look: Look) {
  if (!person.userData.seat) return
  const rider = person as Rider
  const { reach, simple, feet } = rider.userData.seat as Seat
  rider.userData.model = look.model
  const fill = (into: THREE.BufferGeometry, shape: THREE.BufferGeometry) => {
    for (const name of ['position', 'normal', 'uv']) into.setAttribute(name, shape.getAttribute(name))
    into.setIndex(shape.index)
    into.computeBoundingSphere()
  }
  const poses = POSES.get(rider.geometry)
  const first = rider.geometry
  loadSeated(look.model, look.female === true, reach === true, poses ? feetAt(0) : feet).then(async ({ near, far, map, crown }) => {
    if (rider.userData.model !== look.model) return // Changed again while loading.
    const shape = simple ? far : near
    for (const pose of poses ?? [first]) fill(pose, shape)
    rider.material.map = map
    rider.material.needsUpdate = true
    const helmet = rider.getObjectByName('helmet') as THREE.Mesh | undefined
    if (helmet) {
      // Move the shape, not the object, so copies follow.
      const [to, was] = [new THREE.Vector3(crown.x, crown.y + 0.1, crown.z - 0.02), (rider.userData.crown as THREE.Vector3 | undefined) ?? new THREE.Vector3()]
      helmet.geometry.translate(to.x - was.x, to.y - was.y, to.z - was.z)
      rider.userData.crown = to
    }
    // The other positions of the legs come one by one, so the game never stops for them.
    for (let i = 1; i < (poses?.length ?? 0); i++) {
      await new Promise((done) => setTimeout(done, 60))
      const next = await loadSeated(look.model, look.female === true, true, feetAt((i / POSE_COUNT) * Math.PI * 2))
      if (rider.userData.model !== look.model) return
      fill(poses![i], simple ? next.far : next.near)
    }
  }).catch((problem) => console.warn('A rider could not be loaded.', problem))
}
