import * as THREE from 'three'
import { VEHICLES, type VehicleKind } from '../driving.ts'
import { GLASS } from '../modelBuilder.ts'
import { PLAYER_LOOKS, type Look } from '../people/looks.ts'
import { makeSign } from '../signs.ts'
import type { Feet } from '../people/models.ts'
import { seatedPerson, type VehicleModel } from './model.ts'
import { drawn, kerbShape, simplePart, skinOf, type Piece } from './parts.ts'

/** Paint is a number, so it is short to send. A vehicle taken from traffic keeps its colour, also for other players. */
const COLORS: Partial<Record<VehicleKind, number[]>> = {
  scooter: [0xb03226, 0x2c5d94, 0xe6dcc6, 0x1f8f8f],
  bike: [0x1b1d22, 0x9c1f22, 0x27497c],
  cycle: [0x1f5a50],
  /** The last one is a taxi, with yellow number plates. */
  car: [0xe9e6de, 0xa82a2c, 0x2f6394, 0xe9e6de],
  van: [0xd99a2b, 0x3f8790],
}
const isTaxi = (paint: number) => paint % 4 === 3
const colorOf = (kind: VehicleKind, paint: number) => COLORS[kind]?.[paint % COLORS[kind].length] ?? 0xffffff

type Plan = {
  wheel: number
  /** Half the distance between left and right wheels. 0 for one wheel in the middle. */
  front: number
  back: number
  /** Top of the seat, and how far back it is. Cars and vans have dark windows, so nobody is seen. */
  seat?: { x?: number; y: number; z: number; helmet?: boolean; feet?: Feet }
  /** The slanted axis that the handlebar and front wheel turn around: a point on it, and how far it leans back. */
  bar?: { y: number; z: number; lean: number }
  glass?: boolean
}

const PLANS: Record<VehicleKind, Plan> = {
  auto: { wheel: 0.25, front: 0, back: 0.58, seat: { y: 0.78, z: -0.12, feet: [[-0.13, -0.4, -0.38], [0.13, -0.4, -0.38]] }, bar: { y: 0.25, z: -1.12, lean: 0.49 }, glass: true },
  scooter: { wheel: 0.24, front: 0, back: 0, seat: { y: 0.86, z: 0.18, helmet: true, feet: [[-0.11, -0.465, -0.36], [0.11, -0.465, -0.32]] }, bar: { y: 0.24, z: -0.64, lean: 0.256 } },
  bike: { wheel: 0.3, front: 0, back: 0, seat: { y: 0.84, z: 0.2, helmet: true, feet: [[-0.175, -0.56, -0.13], [0.175, -0.56, -0.13]] }, bar: { y: 0.3, z: -0.7, lean: 0.38 } },
  cycle: { wheel: 0.33, front: 0, back: 0, seat: { y: 0.86, z: 0.2, feet: [[-0.13, -0.45, 0.06], [0.13, -0.65, -0.19]] }, bar: { y: 0.33, z: -0.55, lean: 0.207 } },
  car: { wheel: 0.29, front: 0.7, back: 0.7 },
  van: { wheel: 0.31, front: 0.64, back: 0.66 },
  bus: { wheel: 0.48, front: 1.08, back: 1.08, seat: { x: 0.65, y: 1.35, z: -3.6 }, glass: true },
}

/** Bikes lean on their stand when nobody sits on them. */
export const ON_STAND = 0.09
export const onTwoWheels = (kind: VehicleKind) => PLANS[kind].back === 0

const BRAKE_LIGHT = new THREE.MeshBasicMaterial({ color: 0xff2a18 })
BRAKE_LIGHT.userData.shared = true

/** One wheel in the middle, or a left and a right one. */
const wheelsAt = (half: number): Piece[] => (half ? [-half, half] : [0]).map((x) => ({ part: 'wheel', x, left: x < 0 }))
const bodyPieces = (kind: VehicleKind, paint: number): Piece[] => ['body', 'head', ...(kind === 'car' ? [isTaxi(paint) ? 'taxiplates' : 'whiteplates'] : [])]

type Wish = { paint?: number; /** Who drives. */ look?: Look; /** Traffic: fewer moving parts, so it is cheaper to draw. */ simple?: boolean }

export function makeVehicle(kind: VehicleKind, { paint = 0, look = PLAYER_LOOKS[0].look, simple = false }: Wish = {}): VehicleModel {
  const plan = PLANS[kind]
  const { back, front } = VEHICLES[kind].axles
  const color = colorOf(kind, paint)
  const [root, tilt, body] = [new THREE.Group(), new THREE.Group(), new THREE.Group()]
  root.add(tilt)
  tilt.add(body)

  const { seat, bar } = plan
  const rider = seat ? seatedPerson(seat.y, seat.z, look, { helmet: seat.helmet, feet: seat.feet, simple }) : new THREE.Group()
  rider.position.x = seat?.x ?? 0
  const brake = simplePart(kind, 'brake', BRAKE_LIGHT)
  brake.visible = false
  body.add(drawn(kind, [...bodyPieces(kind, paint), ...(simple && bar ? ['fork', 'forkhead'] : [])], color), brake, rider)
  if (plan.glass) body.add(simplePart(kind, 'glass', GLASS))
  if (kind === 'bus') {
    const sign = makeSign('ನಗರ ಬಸ್', 'City Bus', 1.86, 0.3, '#14161a', '#ffc24d')
    sign.position.set(0, 2.84, -4.762)
    sign.rotation.y = Math.PI
    body.add(sign)
  }

  // Bikes stand on it while nobody rides them.
  const stand = !simple && onTwoWheels(kind) ? simplePart(kind, 'stand', skinOf(color)) : null
  if (stand) tilt.add(stand)

  const model: VehicleModel = { root, tilt, body, rider, brake, stand, wheels: [], front: [], wheelRadius: plan.wheel }
  /** Wheels on one axle that roll together. */
  const axle = (into: THREE.Object3D, pieces: Piece[], x: number, z: number) => {
    const holder = new THREE.Group()
    holder.position.set(x, plan.wheel, z)
    const rolling = new THREE.Group().add(drawn(kind, pieces, color))
    into.add(holder.add(rolling))
    model.wheels.push(rolling)
    return holder
  }

  axle(tilt, wheelsAt(plan.back), 0, back)
  if (simple) axle(tilt, wheelsAt(plan.front), 0, front)
  else if (bar) {
    // The handlebar, fork and front wheel turn together around the slanted axis.
    const axis = new THREE.Group()
    axis.position.set(0, bar.y, bar.z)
    axis.rotation.x = bar.lean
    const turning = new THREE.Group()
    const straight = new THREE.Group()
    straight.rotation.x = -bar.lean
    straight.position.set(0, -bar.y, -bar.z).applyAxisAngle(new THREE.Vector3(1, 0, 0), -bar.lean)
    tilt.add(axis.add(turning.add(straight)))
    straight.add(drawn(kind, ['fork', 'forkhead'], color))
    axle(straight, wheelsAt(0), 0, front)
    model.front.push(turning)
  } else {
    for (const x of [-plan.front, plan.front]) model.front.push(axle(tilt, [{ part: 'wheel', x: 0, left: x < 0 }], x, front))
  }
  return model
}

/** A light copy for the kerb, made once and repeated all over the city. */
export function parkedShape(kind: 'scooter' | 'bike', paint: number) {
  const { front, back } = VEHICLES[kind].axles
  const wheels = [front, back].map((z) => ({ part: 'wheel', x: 0, y: PLANS[kind].wheel, z, left: false }))
  return kerbShape(kind, colorOf(kind, paint), ['body', 'head', 'fork', 'forkhead', 'stand', ...wheels], ON_STAND)
}
