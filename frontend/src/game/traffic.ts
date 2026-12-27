import * as THREE from 'three'
import type { Obstacle } from './collisions.ts'
import { gapAhead, laneOf, Trail, type Spot, type Thing } from './route.ts'
import type { Heavy } from './people/crowd.ts'
import { makeAuto } from './vehicles/auto.ts'
import type { VehicleModel } from './vehicles/model.ts'
import { makeScooter } from './vehicles/scooter.ts'
import { EDGES, nearestRoad, type Way } from './world/network.ts'
import { groundHeight } from './world/plan.ts'

const APPEAR = [70, 170]
const LOOK_AHEAD = 16

type Mover = {
  trail: Trail
  speed: number
  cruise: number
  halfWidth: number
  nose: number
  spot: Spot
  body: THREE.Object3D
  wheels: THREE.Object3D[]
}

/** Vehicles that drive around near the player, keep left and stop for people. Far ones are moved closer and used again. */
export class Traffic {
  readonly group = new THREE.Group()
  private readonly movers: Mover[] = []

  constructor(amount: number) {
    const originals = [makeAuto(), makeScooter(0xb8402f), makeScooter(0x35608f), makeScooter(0x4d4a52)]
    for (let i = 0; i < amount; i++) {
      const auto = i % 2 === 0
      const copy = copyOf(auto ? originals[0] : originals[1 + (i % 3)])
      this.group.add(copy.body)
      const trail = new Trail({ edge: EDGES[0], forward: true }, 0)
      this.movers.push({
        trail, ...copy, speed: 0, spot: { x: 1e6, z: 1e6, heading: 0 },
        cruise: (auto ? 7 : 8.4) + ((i * 7) % 5) * 0.35,
        halfWidth: auto ? 0.72 : 0.42, nose: auto ? 1.4 : 0.9,
      })
    }
  }

  /** Puts a vehicle on a road that is close, but not where the player would see it appear. */
  private place(me: Mover, x: number, z: number, heading: number, closer: boolean) {
    for (let tries = 0; tries < 12; tries++) {
      const angle = Math.random() * Math.PI * 2
      const far = closer ? 15 + Math.random() * 140 : APPEAR[0] + Math.random() * (APPEAR[1] - APPEAR[0])
      const [px, pz] = [x + Math.cos(angle) * far, z + Math.sin(angle) * far]
      const inView = -Math.sin(heading) * (px - x) - Math.cos(heading) * (pz - z) > 0
      if (!closer && inView && far < 130) continue
      const road = nearestRoad(px, pz)
      if (!road || Math.hypot(road.x - x, road.z - z) < 12) continue
      const way: Way = { edge: road.edge, forward: road.edge.oneway || Math.random() < 0.5 }
      const lane = laneOf(way)
      if (lane.length < 6) continue
      const trail = new Trail(way, Math.random() * (lane.length - 3), Math.random() < 0.5 ? 1 : -1)
      const spot = trail.at()
      if (this.movers.some((other) => other !== me && Math.hypot(other.spot.x - spot.x, other.spot.z - spot.z) < 9)) continue
      Object.assign(me, { trail, spot, speed: me.cruise * 0.6 })
      return
    }
  }

  /** things are the player and their parked vehicles. */
  update(dt: number, things: Thing[], x: number, z: number, heading: number) {
    this.movers.forEach((me, index) => {
      const far = Math.hypot(me.spot.x - x, me.spot.z - z)
      if (far > 210) this.place(me, x, z, heading, far > 5000)
      const others: Thing[] = [...things]
      this.movers.forEach((other, otherIndex) => {
        if (other === me) return
        // At a crossing only one of the two gives way, or both would wait forever.
        const crossing = Math.abs(Math.cos(other.spot.heading - me.spot.heading)) < 0.7
        if (crossing && index < otherIndex) return
        // Someone coming towards us is in their own lane.
        if (Math.cos(other.spot.heading - me.spot.heading) < -0.7) return
        others.push({ x: other.spot.x, z: other.spot.z, r: other.halfWidth + 0.35 })
      })
      const gap = gapAhead(me.spot, me.halfWidth, others, LOOK_AHEAD) - me.nose
      // Slow down for bends. Stop about two metres behind whatever is in front.
      const ahead = me.trail.at(6).heading - me.spot.heading
      const bend = Math.abs(Math.atan2(Math.sin(ahead), Math.cos(ahead)))
      const wanted = Math.min(me.cruise * (1 - Math.min(0.6, bend * 0.6)), Math.max(0, (gap - 2) * 0.9))
      const change = wanted < me.speed ? 12 : 2.4
      me.speed += Math.max(-change * dt, Math.min(change * dt, wanted - me.speed))
      me.trail.move(me.speed * dt)
      me.spot = me.trail.at()

      me.body.position.set(me.spot.x, groundHeight(me.spot.x, me.spot.z), me.spot.z)
      me.body.rotation.y = me.spot.heading
      for (const wheel of me.wheels) wheel.rotation.x -= (me.speed * dt) / 0.25
    })
  }

  /** Everything people should step away from. */
  heavies(): Heavy[] {
    return this.movers.map(({ spot, speed, halfWidth, nose }) => ({ ...spot, speed, halfWidth, nose }))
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
