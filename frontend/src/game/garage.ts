import type { Ground, Obstacle } from './collisions.ts'
import { floorBelow, inTheWay, overlap, PERSON } from './collisions.ts'
import { VEHICLES, type VehicleKind } from './driving.ts'
import { Vehicle } from './vehicles/index.ts'
import { BODY_RADIUS } from './walking.ts'

const REACH = 1.7

/** The player's three vehicles. The ones not being driven stay parked where they were left. */
export class Garage {
  readonly vehicles: Vehicle[]

  constructor(places: { kind: VehicleKind; x: number; z: number; heading: number }[]) {
    this.vehicles = places.map(({ kind, x, z, heading }) => new Vehicle(kind, x, z, heading))
  }

  find(kind: VehicleKind) {
    return this.vehicles.find((vehicle) => vehicle.kind === kind)!
  }

  /** Vehicles are solid. Each is a row of circles along its length. */
  obstacles(except?: Vehicle): Obstacle[] {
    return this.vehicles.filter((v) => v !== except).flatMap(circlesOf)
  }

  /** The vehicle close enough to get into, if there is one. */
  within(x: number, z: number) {
    let best: Vehicle | null = null
    let bestGap = REACH
    for (const vehicle of this.vehicles) {
      for (const c of circlesOf(vehicle)) {
        const gap = Math.hypot(x - c.x, z - c.z) - c.r
        if (gap < bestGap) [best, bestGap] = [vehicle, gap]
      }
    }
    return best
  }
}

function circlesOf({ car, kind }: Vehicle) {
  const { bumpers, halfWidth } = VEHICLES[kind]
  const { height } = VEHICLES[kind]
  return bumpers.map((along) => ({
    kind: 'circle' as const,
    x: car.x - Math.sin(car.heading) * along,
    z: car.z - Math.cos(car.heading) * along,
    r: halfWidth,
    bottom: car.y - 0.1,
    top: car.y + height,
  }))
}

/** A free place to stand beside the vehicle: driver's side first, then the other side, then behind. */
export function placeToStepOut(vehicle: Vehicle, obstacles: Obstacle[], ground: Ground) {
  const { car, kind } = vehicle
  const { halfWidth, bumpers } = VEHICLES[kind]
  const side = halfWidth + BODY_RADIUS + 0.35
  const tries = [
    { right: side, along: 0 },
    { right: -side, along: 0 },
    { right: 0, along: Math.min(...bumpers) - halfWidth - 0.8 },
    { right: 0, along: Math.max(...bumpers) + halfWidth + 0.8 },
  ]
  for (const { right, along } of tries) {
    const x = car.x + Math.cos(car.heading) * right - Math.sin(car.heading) * along
    const z = car.z - Math.sin(car.heading) * right - Math.cos(car.heading) * along
    const y = floorBelow(x, z, car.y, PERSON, obstacles, ground)
    if (!obstacles.some((o) => inTheWay(o, y, PERSON) && overlap(x, z, BODY_RADIUS, o))) return { x, y, z }
  }
  return null
}
