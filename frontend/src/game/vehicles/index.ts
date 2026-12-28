import type { Car, VehicleKind } from '../driving.ts'
import { VEHICLES } from '../driving.ts'
import { PLAYER_LOOKS } from '../people/looks.ts'
import { makeAuto } from './auto.ts'
import { makeBus } from './bus.ts'
import type { VehicleModel } from './model.ts'
import { BIKE_COLORS, makeBike } from './bike.ts'
import { makeScooter } from './scooter.ts'
import { makeCar, makeCycle, makeVan } from './trafficModels.ts'

/** Paint is a number, so it is short to send. A vehicle taken from traffic keeps its colour, also for other players. */
export const COLORS = {
  scooter: [0xb8402f, 0x35608f, 0xe6dcc6, 0x2a9696],
  bike: BIKE_COLORS,
  /** The last one is a taxi, with yellow number plates. */
  car: [0xe9e4da, 0xb23a3a, 0x3f6f96, 0xe9e4da],
  van: [0xd9a441, 0x4f8a94],
}
export const isTaxi = (paint: number) => paint % COLORS.car.length === 3
const from = (list: number[], paint: number) => list[paint % list.length]

const MAKERS: Record<VehicleKind, (paint: number) => VehicleModel> = {
  auto: () => makeAuto(),
  scooter: (paint) => makeScooter(from(COLORS.scooter, paint)),
  bike: (paint) => makeBike(from(COLORS.bike, paint)),
  cycle: () => makeCycle(PLAYER_LOOKS[0].look),
  car: (paint) => makeCar(from(COLORS.car, paint), isTaxi(paint), true),
  van: (paint) => makeVan(from(COLORS.van, paint), true),
  bus: () => makeBus(),
}

/** How far each body leans in a turn. Plus leans into it, minus rolls outwards. */
const LEAN: Record<VehicleKind, number> = { auto: -0.12, scooter: 0.55, bike: 0.7, cycle: 0.3, car: -0.05, van: -0.09, bus: -0.05 }
const DIP: Record<VehicleKind, number> = { auto: 0.011, scooter: 0.009, bike: 0.008, cycle: 0.004, car: 0.007, van: 0.009, bus: 0.007 }

/** A vehicle in the world: its physics numbers and its 3D model. */
export class Vehicle {
  readonly id: string
  readonly kind: VehicleKind
  readonly paint: number
  readonly car: Car
  readonly model: VehicleModel
  private lastSpeed = 0
  private push = 0

  constructor(id: string, kind: VehicleKind, paint: number, x: number, z: number, heading: number) {
    this.id = id
    this.kind = kind
    this.paint = paint
    this.car = { x, y: 0, z, fall: 0, heading, speed: 0, steer: 0, pedal: 0 }
    this.model = MAKERS[kind](paint)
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
