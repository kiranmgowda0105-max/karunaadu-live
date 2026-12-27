import * as THREE from 'three'
import type { Obstacle } from './collisions.ts'
import { gapAhead, LOOPS, Route, type Spot, type Thing } from './route.ts'
import { makeAuto } from './vehicles/auto.ts'
import type { VehicleModel } from './vehicles/model.ts'
import { makeScooter } from './vehicles/scooter.ts'
import { groundHeight } from './world/plan.ts'

const PER_LOOP = 4
const SHOW_WITHIN = 150
const LOOK_AHEAD = 16

type Mover = {
  route: Route
  distance: number
  speed: number
  cruise: number
  halfWidth: number
  nose: number
  spot: Spot
  body: THREE.Object3D
  wheels: THREE.Object3D[]
  waited: number
}

/** A few autos and scooters that drive around blocks, keep to their lane and stop for you. */
export class Traffic {
  readonly group = new THREE.Group()
  private readonly movers: Mover[] = []
  private readonly originals: VehicleModel[]

  constructor(amount: number) {
    this.originals = [makeAuto(), makeScooter(0xb8402f), makeScooter(0x35608f), makeScooter(0x4d4a52)]
    LOOPS.forEach((loop, l) => {
      const route = new Route(loop)
      const count = Math.round(PER_LOOP * amount)
      for (let i = 0; i < count; i++) {
        const auto = (i + l) % 2 === 0
        const copy = copyOf(auto ? this.originals[0] : this.originals[1 + ((i + l) % 3)])
        this.group.add(copy.body)
        const distance = (route.length * (i + 0.35)) / count
        this.movers.push({
          route, distance, ...copy, speed: 0, waited: 0,
          cruise: (auto ? 7 : 8.4) + ((i * 7 + l * 3) % 5) * 0.35,
          halfWidth: auto ? 0.72 : 0.42, nose: auto ? 1.4 : 0.9,
          spot: route.at(distance),
        })
      }
    })
  }

  /** things are the player and their parked vehicles. */
  update(dt: number, things: Thing[], playerX: number, playerZ: number) {
    this.movers.forEach((me, index) => {
      const others: Thing[] = [...things]
      this.movers.forEach((other, otherIndex) => {
        if (other === me) return
        // At a crossing only one of the two gives way, or both would wait forever.
        const crossing = Math.abs(Math.cos(other.spot.heading - me.spot.heading)) < 0.7
        if (crossing && index < otherIndex) return
        others.push({ x: other.spot.x, z: other.spot.z, r: other.halfWidth + 0.35 })
      })
      const gap = gapAhead(me.spot, me.halfWidth, others, LOOK_AHEAD) - me.nose
      // Stop about two metres behind whatever is in front.
      const wanted = Math.min(me.cruise, Math.max(0, (gap - 2) * 0.9))
      const change = wanted < me.speed ? 12 : 2.4
      me.speed += Math.max(-change * dt, Math.min(change * dt, wanted - me.speed))
      me.distance += me.speed * dt
      me.spot = me.route.at(me.distance)

      const near = Math.hypot(me.spot.x - playerX, me.spot.z - playerZ) < SHOW_WITHIN
      me.body.visible = near
      if (!near) return
      me.body.position.set(me.spot.x, groundHeight(me.spot.x, me.spot.z), me.spot.z)
      me.body.rotation.y = me.spot.heading
      for (const wheel of me.wheels) wheel.rotation.x -= (me.speed * dt) / 0.25
    })
  }

  /** So the player can't drive or walk through traffic. */
  obstaclesNear(x: number, z: number): Obstacle[] {
    const list: Obstacle[] = []
    for (const { spot, halfWidth, nose } of this.movers) {
      if (Math.abs(spot.x - x) > 12 || Math.abs(spot.z - z) > 12) continue
      for (const along of [nose - halfWidth, halfWidth - nose]) {
        list.push({ kind: 'circle', x: spot.x - Math.sin(spot.heading) * along, z: spot.z - Math.cos(spot.heading) * along, r: halfWidth })
      }
    }
    return list
  }
}

/** Copies share their shapes and paint with the original, so 30 autos cost little memory. */
function copyOf(original: VehicleModel) {
  const body = original.root.clone(true)
  const before: THREE.Object3D[] = []
  const after: THREE.Object3D[] = []
  original.root.traverse((part) => before.push(part))
  body.traverse((part) => after.push(part))
  return { body, wheels: original.wheels.map((wheel) => after[before.indexOf(wheel)]) }
}
