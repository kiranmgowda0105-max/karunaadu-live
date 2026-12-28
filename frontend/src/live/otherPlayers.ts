import * as THREE from 'three'
import { Person } from '../game/person.ts'
import { Vehicle } from '../game/vehicles/index.ts'
import { PLAYER_LOOKS } from '../game/people/looks.ts'
import { restWhileHidden } from '../game/still.ts'
import { setRider } from '../game/vehicles/model.ts'
import { turnRadiusAt, VEHICLES, type VehicleKind } from '../game/driving.ts'
import type { Roster } from './roster.ts'

type Body = { look: number; person: Person; vehicles: Map<string, Vehicle>; height: number }

/** Draws the other real people in the room. */
export class OtherPlayers {
  readonly group = new THREE.Group()
  /** Where each one is on screen right now. The name tags and the mic use this. */
  readonly places = new Map<string, { x: number; y: number; z: number; top: number }>()
  private readonly bodies = new Map<string, Body>()
  private readonly roster: Roster

  get people() {
    return [...this.bodies.values()].map(({ person }) => person)
  }

  constructor(roster: Roster) {
    this.roster = roster
  }

  update(dt: number, floorAt: (x: number, z: number, from: number) => number, view: number, from: { x: number; z: number }) {
    for (const [id, body] of this.bodies) {
      if (this.roster.players.has(id)) continue
      this.group.remove(body.person.root, ...[...body.vehicles.values()].map((v) => v.model.root))
      this.bodies.delete(id)
      this.places.delete(id)
    }
    const now = performance.now()
    for (const other of this.roster.players.values()) {
      const body = this.bodies.get(other.id) ?? this.make(other.id, other.look)
      const spot = other.track.at(now)
      const ground = floorAt(spot.x, spot.z, body.height)
      body.height += (ground - body.height) * Math.min(1, 14 * dt)
      const distance = Math.hypot(spot.x - from.x, spot.z - from.z)
      const near = distance < view
      body.person.detail(distance)
      const driving = other.mode === 'driving' && other.vehicle !== ''

      body.person.root.visible = near && !driving
      for (const vehicle of body.vehicles.values()) vehicle.model.root.visible = false
      if (driving && other.vehicle) {
        const vehicle = this.vehicle(body, other.vehicle, this.roster.vehicleOf(other.id)?.paint ?? 0)
        vehicle.model.root.visible = near
        // They send only where they are, so the steering is worked out from how fast they turn.
        const turned = spot.heading - vehicle.model.root.rotation.y
        const turnRate = Math.atan2(Math.sin(turned), Math.cos(turned)) / Math.max(dt, 0.001)
        const steer = Math.abs(spot.speed) > 1 ? (turnRate * turnRadiusAt(spot.speed, VEHICLES[other.vehicle])) / spot.speed : 0
        vehicle.car.steer += (Math.max(-1, Math.min(1, steer)) - vehicle.car.steer) * Math.min(1, 8 * dt)
        vehicle.car.speed = spot.speed
        vehicle.draw(spot, body.height, dt)
      } else {
        body.person.draw(spot.x, body.height, spot.z, spot.heading, Math.abs(spot.speed), dt)
      }
      const top = driving && other.vehicle ? VEHICLES[other.vehicle].height + 0.5 : 2.05
      this.places.set(other.id, { x: spot.x, y: body.height, z: spot.z, top })
    }
  }

  private make(id: string, look: number): Body {
    const body: Body = { look, person: new Person(look), vehicles: new Map(), height: 0 }
    this.group.add(body.person.root)
    this.bodies.set(id, body)
    return body
  }

  /** Built the first time someone drives that vehicle. */
  private vehicle(body: Body, kind: VehicleKind, paint: number) {
    const key = `${kind} ${paint}`
    let vehicle = body.vehicles.get(key)
    if (!vehicle) {
      vehicle = new Vehicle('', kind, paint, 0, 0, 0)
      setRider(vehicle.model.rider, PLAYER_LOOKS[body.look % PLAYER_LOOKS.length].look)
      body.vehicles.set(key, vehicle)
      restWhileHidden(vehicle.model.root)
      this.group.add(vehicle.model.root)
    }
    return vehicle
  }
}
