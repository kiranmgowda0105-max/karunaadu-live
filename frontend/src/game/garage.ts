import * as THREE from 'three'
import type { Ground, Obstacle } from './collisions.ts'
import { floorBelow, inTheWay, overlap, PERSON } from './collisions.ts'
import { VEHICLES, type VehicleKind } from './driving.ts'
import type { Thing } from './route.ts'
import { Vehicle } from './vehicles/index.ts'
import { BODY_RADIUS } from './walking.ts'
import { nearestRoad } from './world/network.ts'
import { AREAS, stopOnRoad } from './world/plan.ts'

const REACH = 1.7

/** One vehicle that stands somewhere. The id is the same in every browser, so the server knows which one is meant. */
export type Claim = { id: string; kind: VehicleKind; paint: number; x: number; z: number; heading: number }

/** These wait at the kerb behind the place where people arrive: which one, its paint and how many metres behind. There is room to pull out. */
const WAITING: [VehicleKind, number, number][] = [['auto', 0, 9], ['bike', 1, 13.5], ['car', 1, 21], ['van', 1, 31], ['scooter', 3, 37], ['bus', 0, 51]]

/** The vehicles at the kerb in each area. Always the same ones, so all players see them in the same place. */
export function waitingVehicles(): Claim[] {
  const list: Claim[] = []
  for (const { id, arrive } of AREAS) {
    for (const [kind, paint, behind] of WAITING) {
      const [x, z] = [arrive.x + Math.sin(arrive.heading) * behind, arrive.z + Math.cos(arrive.heading) * behind]
      const road = nearestRoad(x, z)
      const { halfWidth, bumpers } = VEHICLES[kind]
      const room = bumpers[0] + halfWidth + 5
      if (!road || road.gap > 0 || road.edge.half < halfWidth * 2.2 || road.along < room || road.along > road.edge.length - room) continue
      const left = (road.edge.half - halfWidth - 0.35) / road.edge.half
      list.push({ id: `w-${id}-${kind}`, kind, paint, ...stopOnRoad(x, z, arrive.heading, road.edge.oneway ? left / 2 + 0.5 : left) })
    }
  }
  return list
}

/** Every vehicle that stands still, and the one the player drives. A model is built only when the player comes near. */
export class Garage {
  readonly group = new THREE.Group()
  readonly vehicles: Vehicle[] = []
  private readonly far = new Map<string, Claim>()

  constructor(places: Claim[]) {
    for (const place of places) this.far.set(place.id, place)
  }

  find(id: string) {
    return this.vehicles.find((vehicle) => vehicle.id === id) ?? null
  }

  /** Parks a vehicle at a place, whether it is new here or not. */
  put(claim: Claim) {
    const { id } = claim
    if (this.vehicles.some((vehicle) => vehicle.id === id)) this.remove(id)
    this.far.set(id, claim)
  }

  /** Builds the model now. */
  build(claim: Claim, y: number) {
    const { id, kind, paint, x, z, heading } = claim
    this.remove(id)
    const vehicle = new Vehicle(id, kind, paint, x, z, heading)
    vehicle.model.rider.visible = false
    vehicle.moveTo({ x, y, z, heading })
    this.vehicles.push(vehicle)
    this.group.add(vehicle.model.root)
    return vehicle
  }

  remove(id: string) {
    this.far.delete(id)
    const vehicle = this.find(id)
    if (!vehicle) return
    this.vehicles.splice(this.vehicles.indexOf(vehicle), 1)
    this.group.remove(vehicle.model.root)
  }

  /** Builds what comes near, one in each picture, and hides what is far. */
  update(x: number, z: number, view: number, floorAt: (x: number, z: number, from: number) => number) {
    for (const { car, model } of this.vehicles) model.root.visible = Math.hypot(car.x - x, car.z - z) < view
    for (const claim of this.far.values()) {
      if (Math.hypot(claim.x - x, claim.z - z) > view) continue
      this.build(claim, floorAt(claim.x, claim.z, 0.2))
      return
    }
  }

  /** Where everything is, to build the game again after a change of quality. */
  claims(): Claim[] {
    return [...this.far.values(), ...this.vehicles.map(claimOf)]
  }

  /** Vehicles are solid. Each is a row of circles along its length. */
  obstacles(except?: Vehicle): Obstacle[] {
    return this.vehicles.filter((v) => v !== except).flatMap(circlesOf)
  }

  /** The same circles for the traffic, which drives around them. */
  things(except: Vehicle | null): Thing[] {
    return this.vehicles.filter((v) => v !== except).flatMap(circlesOf)
  }

  /** The vehicle close enough to get into, if there is one, and how far away it is. */
  within(x: number, z: number, reach = REACH) {
    let best: { vehicle: Vehicle; gap: number } | null = null
    for (const vehicle of this.vehicles) {
      for (const c of circlesOf(vehicle)) {
        const gap = Math.hypot(x - c.x, z - c.z) - c.r
        if (gap < (best?.gap ?? reach)) best = { vehicle, gap }
      }
    }
    return best
  }
}

export const claimOf = ({ id, kind, paint, car: { x, z, heading } }: Vehicle): Claim => ({ id, kind, paint, x, z, heading })

function circlesOf({ car, kind }: Vehicle) {
  const { bumpers, halfWidth, height } = VEHICLES[kind]
  return bumpers.map((along) => ({
    kind: 'circle' as const,
    x: car.x - Math.sin(car.heading) * along,
    z: car.z - Math.cos(car.heading) * along,
    r: halfWidth,
    bottom: car.y - 0.1,
    top: car.y + height,
  }))
}

/** A free place to stand beside the vehicle: one side first, then the other side, then behind. */
export function placeToStepOut(vehicle: Vehicle, obstacles: Obstacle[], ground: Ground, first: 'left' | 'right' = 'right') {
  const { car, kind } = vehicle
  const { halfWidth, bumpers } = VEHICLES[kind]
  const side = (halfWidth + BODY_RADIUS + 0.35) * (first === 'right' ? 1 : -1)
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
