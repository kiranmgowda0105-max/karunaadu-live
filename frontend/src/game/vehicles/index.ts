import type { Car, VehicleKind } from '../driving.ts'
import { turnRadiusAt, VEHICLES, wheelAngle } from '../driving.ts'
import { makeVehicle, ON_STAND, onTwoWheels } from './makers.ts'
import type { VehicleModel } from './model.ts'

/** How far the body rolls to the outside in a hard turn, and how far the nose dips when braking, in radians. */
const ROLL: Record<VehicleKind, number> = { auto: 0.065, scooter: 0, bike: 0, cycle: 0, car: 0.045, van: 0.06, bus: 0.04 }
const DIP: Record<VehicleKind, number> = { auto: 0.007, scooter: 0.006, bike: 0.006, cycle: 0.002, car: 0.0055, van: 0.006, bus: 0.004 }
/** How much a waiting engine shakes the body, in metres. */
const SHAKE: Record<VehicleKind, number> = { auto: 0.0035, scooter: 0.0015, bike: 0.002, cycle: 0, car: 0.0008, van: 0.002, bus: 0.003 }
const GRAVITY = 9.8
const FURTHEST_LEAN = 0.62

/** How far someone on two wheels leans into a turn, so that they don't fall over. Used by the traffic too. */
export const leanFor = (sidePull: number) => Math.max(-FURTHEST_LEAN, Math.min(FURTHEST_LEAN, Math.atan(sidePull / GRAVITY) * 0.8))

/** A value on a spring: it swings a little and comes to rest. */
class Spring {
  value = 0
  private speed = 0

  move(goal: number, dt: number) {
    // Small steps, or a slow computer would make it swing more and more.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) {
      const step = Math.min(left, 0.008)
      this.speed += ((goal - this.value) * 130 - this.speed * 12) * step
      this.value += this.speed * step
    }
    return this.value
  }

  rest() {
    this.value = this.speed = 0
  }
}

/** A vehicle in the world: its physics numbers and its 3D model. */
export class Vehicle {
  readonly id: string
  readonly kind: VehicleKind
  readonly paint: number
  readonly car: Car
  readonly model: VehicleModel
  private lastSpeed = 0
  private lastY = 0
  private time = 0
  /** Speeding up or braking, made smooth. */
  private push = 0
  private readonly nod = new Spring()
  private readonly roll = new Spring()
  private readonly bounce = new Spring()

  constructor(id: string, kind: VehicleKind, paint: number, x: number, z: number, heading: number) {
    this.id = id
    this.kind = kind
    this.paint = paint
    this.car = { x, y: 0, z, fall: 0, heading, speed: 0, steer: 0, pedal: 0 }
    this.model = makeVehicle(kind, { paint })
  }

  /** Puts it somewhere else, standing still. */
  moveTo(place: { x: number; y: number; z: number; heading: number }) {
    Object.assign(this.car, place, { fall: 0, speed: 0, steer: 0, pedal: 0 })
    this.lastSpeed = this.push = 0
    for (const spring of [this.nod, this.roll, this.bounce]) spring.rest()
    const { body, tilt, front, brake, stand } = this.model
    if (stand) stand.visible = true
    body.rotation.set(0, 0, 0)
    body.position.y = 0
    tilt.rotation.z = onTwoWheels(this.kind) ? ON_STAND : 0
    brake.visible = false
    for (const holder of front) holder.rotation.y = 0
    this.draw(place, place.y, 0)
  }

  /** Moves the 3D model to a position, rolls and steers its wheels, and lets the body move on its springs. */
  draw(at: { x: number; z: number; heading: number }, y: number, dt: number) {
    const { car, model, kind } = this
    const spec = VEHICLES[kind]
    model.root.position.set(at.x, y, at.z)
    model.root.rotation.y = at.heading
    const climbed = y - this.lastY
    this.lastY = y
    if (dt <= 0) return
    if (model.stand) model.stand.visible = false
    for (const wheel of model.wheels) wheel.rotation.x -= (car.speed * dt) / model.wheelRadius
    for (const holder of model.front) holder.rotation.y = wheelAngle(car.steer, car.speed, spec)

    const sidePull = (car.speed * Math.abs(car.speed) * car.steer) / turnRadiusAt(car.speed, spec)
    if (onTwoWheels(kind)) model.tilt.rotation.z += (leanFor(sidePull) - model.tilt.rotation.z) * Math.min(1, 9 * dt)
    else model.body.rotation.z = this.roll.move((-sidePull / 14) * ROLL[kind], dt)

    // Braking pushes the body forward, so the nose dips. Speeding up lifts it.
    const acceleration = Math.max(-12, Math.min(8, (car.speed - this.lastSpeed) / dt))
    this.lastSpeed = car.speed
    this.push += (acceleration - this.push) * Math.min(1, 12 * dt)
    model.body.rotation.x = this.nod.move(this.push * DIP[kind], dt)

    // The wheels go up a kerb first. The body follows on its springs.
    if (Math.abs(climbed) < 0.3) this.bounce.value -= climbed * 0.6
    this.bounce.value = Math.max(-0.07, Math.min(0.07, this.bounce.value))
    this.time += dt
    const slow = 1 - Math.min(1, Math.abs(car.speed) / 6)
    model.body.position.y = this.bounce.move(0, dt) + Math.sin(this.time * 71) * SHAKE[kind] * slow

    const braking = this.push < -1.4 || (Math.abs(car.speed) < 0.15 && car.pedal < 0.1)
    model.brake.visible = braking
  }
}
