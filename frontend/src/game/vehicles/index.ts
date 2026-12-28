import type { Car, VehicleKind } from '../driving.ts'
import { VEHICLES } from '../driving.ts'
import { makeAuto } from './auto.ts'
import { makeBus } from './bus.ts'
import type { VehicleModel } from './model.ts'
import { makeScooter } from './scooter.ts'

const MAKERS: Record<VehicleKind, () => VehicleModel> = { auto: makeAuto, scooter: makeScooter, bus: makeBus }

/** How far each body leans in a turn. Plus leans into it, minus rolls outwards. */
const LEAN: Record<VehicleKind, number> = { auto: -0.12, scooter: 0.55, bus: -0.05 }
const DIP: Record<VehicleKind, number> = { auto: 0.011, scooter: 0.009, bus: 0.007 }

/** A vehicle in the world: its physics numbers and its 3D model. */
export class Vehicle {
  readonly kind: VehicleKind
  readonly car: Car
  readonly model: VehicleModel
  private lastSpeed = 0
  private push = 0

  constructor(kind: VehicleKind, x: number, z: number, heading: number) {
    this.kind = kind
    this.car = { x, y: 0, z, fall: 0, heading, speed: 0, steer: 0, pedal: 0 }
    this.model = MAKERS[kind]()
  }

  /** Puts it somewhere else, standing still. */
  moveTo(place: { x: number; y: number; z: number; heading: number }) {
    Object.assign(this.car, place, { fall: 0, speed: 0, steer: 0, pedal: 0 })
    this.lastSpeed = this.push = 0
    this.model.body.rotation.set(0, 0, 0)
    for (const holder of this.model.front) holder.rotation.y = 0
    this.draw(place, place.y, 0)
  }

  /** Moves the 3D model to a position, and makes it lean, dip and roll its wheels. */
  draw(at: { x: number; z: number; heading: number }, y: number, dt: number) {
    const { car, model, kind } = this
    model.root.position.set(at.x, y, at.z)
    model.root.rotation.y = at.heading
    if (dt <= 0) return
    for (const wheel of model.wheels) wheel.rotation.x -= (car.speed * dt) / model.wheelRadius
    for (const holder of model.front) holder.rotation.y = car.steer * 0.5

    const lean = car.steer * (car.speed / VEHICLES[kind].topSpeed) * LEAN[kind]
    model.body.rotation.z += (lean - model.body.rotation.z) * Math.min(1, 8 * dt)
    // Braking pushes the body forward, so the nose dips. Speeding up lifts it.
    const acceleration = Math.max(-12, Math.min(8, (car.speed - this.lastSpeed) / dt))
    this.lastSpeed = car.speed
    this.push += (acceleration - this.push) * Math.min(1, 7 * dt)
    model.body.rotation.x = this.push * DIP[kind]
  }
}
