import * as THREE from 'three'
import type { Obstacle } from './collisions.ts'
import { gapAhead, laneOf, Trail, type Spot, type Thing } from './route.ts'
import type { Heavy } from './people/crowd.ts'
import { makeAuto } from './vehicles/auto.ts'
import type { VehicleModel } from './vehicles/model.ts'
import { makeScooter } from './vehicles/scooter.ts'
import { makeCar, makeCityBus, makeCycle, makeVan } from './vehicles/trafficModels.ts'
import { lightFor, signalClock } from './signals.ts'
import { EDGES, nearestRoad, type Way } from './world/network.ts'
import { groundHeight } from './world/plan.ts'

const APPEAR = [70, 170]
const LOOK_AHEAD = 18
const WIDE_ROAD = 4
/** autos, scooters, cars, buses, vans and cycles. The first eight are a good mix for phones too. */
const MIX = [0, 1, 2, 3, 0, 5, 2, 4, 1, 0, 2, 1, 0, 3, 2, 5, 1, 0, 2, 4]
type Kind = { models: VehicleModel[]; cruise: number; halfWidth: number; nose: number; wide?: boolean }

/** Long vehicles are a row of circles. */
function circlesOf({ spot, halfWidth, nose }: Mover) {
  const reach = nose - halfWidth
  const count = Math.max(1, Math.ceil(reach / halfWidth))
  const [dx, dz] = [Math.sin(spot.heading), Math.cos(spot.heading)]
  return Array.from({ length: count + 1 }, (_, i) => {
    const along = reach - (2 * reach * i) / count
    return { x: spot.x - dx * along, z: spot.z - dz * along, r: halfWidth }
  })
}

type Mover = {
  trail: Trail
  speed: number
  cruise: number
  halfWidth: number
  nose: number
  spot: Spot
  /** Buses and vans stay on the bigger roads. */
  wide: boolean
  waiting: number
  body: THREE.Object3D
  wheels: THREE.Object3D[]
}

/** Vehicles that drive around near the player, keep left and stop for people. Far ones are moved closer and used again. */
export class Traffic {
  readonly group = new THREE.Group()
  private readonly movers: Mover[] = []

  constructor(amount: number) {
    const auto = makeAuto()
    const kinds: Kind[] = [
      { models: [auto], cruise: 7, halfWidth: 0.72, nose: 1.4 },
      { models: [makeScooter(0xb8402f, { model: 'Male_Adult_11' }, true), makeScooter(0x35608f, { model: 'Female_Adult_07', female: true }, true)], cruise: 8.4, halfWidth: 0.42, nose: 0.9 },
      { models: [makeCar(0xe9e4da), makeCar(0xb23a3a), makeCar(0x3f6f96), makeCar(0xe9e4da, true)], cruise: 8.8, halfWidth: 0.82, nose: 1.9 },
      { models: [makeCityBus()], cruise: 6.6, halfWidth: 1.25, nose: 4.7, wide: true },
      { models: [makeVan(0xd9a441), makeVan(0x4f8a94)], cruise: 7.2, halfWidth: 0.82, nose: 2.1, wide: true },
      { models: [makeCycle({ model: 'Business_Male_07' }), makeCycle({ model: 'Wood_Male_01' })], cruise: 3.7, halfWidth: 0.32, nose: 0.85 },
    ]
    for (let i = 0; i < amount; i++) {
      const kind = kinds[MIX[i % MIX.length]]
      const copy = copyOf(kind.models[Math.floor(i / 2) % kind.models.length])
      this.group.add(copy.body)
      const trail = new Trail({ edge: EDGES[0], forward: true }, 0)
      this.movers.push({
        trail, ...copy, speed: 0, spot: { x: 1e6, z: 1e6, heading: 0 },
        cruise: kind.cruise * (1 + ((i * 7) % 5) * 0.045),
        halfWidth: kind.halfWidth, nose: kind.nose, wide: kind.wide ?? false, waiting: 0,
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
      if (!road || Math.hypot(road.x - x, road.z - z) < 14 || (me.wide && road.edge.half < WIDE_ROAD)) continue
      const way: Way = { edge: road.edge, forward: road.edge.oneway || Math.random() < 0.5 }
      const lane = laneOf(way)
      if (lane.length < 6) continue
      const trail = new Trail(way, Math.random() * (lane.length - 3), Math.random() < 0.5 ? 1 : -1, me.wide ? pickWide : undefined)
      const spot = trail.at()
      if (this.movers.some((other) => other !== me && Math.hypot(other.spot.x - spot.x, other.spot.z - spot.z) < 5 + me.nose + other.nose)) continue
      Object.assign(me, { trail, spot, speed: me.cruise * 0.6, waiting: 0 })
      return
    }
  }

  /** things are the player and their parked vehicles. */
  update(dt: number, things: Thing[], x: number, z: number, heading: number) {
    const now = signalClock()
    const circles = this.movers.map(circlesOf)
    this.movers.forEach((me, index) => {
      const far = Math.hypot(me.spot.x - x, me.spot.z - z)
      // Also start again somewhere else after a very long wait that nobody sees.
      if (far > 210 || (me.waiting > 45 && far > 80)) this.place(me, x, z, heading, far > 5000)
      const others: Thing[] = [...things]
      this.movers.forEach((other, otherIndex) => {
        if (other === me) return
        // At a crossing only one of the two gives way, or both would wait forever.
        const crossing = Math.abs(Math.cos(other.spot.heading - me.spot.heading)) < 0.7
        if (crossing && index < otherIndex) return
        // Someone coming towards us is in their own lane.
        if (Math.cos(other.spot.heading - me.spot.heading) < -0.7) return
        if (Math.abs(other.spot.x - me.spot.x) > 30 || Math.abs(other.spot.z - me.spot.z) > 30) return
        others.push(...circles[otherIndex])
      })
      let gap = gapAhead(me.spot, me.halfWidth, others, LOOK_AHEAD + me.nose) - me.nose
      const stop = me.trail.nextStop(me.nose)
      if (stop && stop.distance < LOOK_AHEAD) {
        const light = lightFor(stop.way, now)
        // On amber, stop only if there is still enough room to brake gently.
        if (light === 'red' || (light === 'amber' && stop.distance > (me.speed * me.speed) / 12)) gap = Math.min(gap, stop.distance + 1.7)
      }
      // Slow down for bends. Stop about two metres behind whatever is in front.
      const ahead = me.trail.at(6).heading - me.spot.heading
      const bend = Math.abs(Math.atan2(Math.sin(ahead), Math.cos(ahead)))
      const wanted = Math.min(me.cruise * (1 - Math.min(0.6, bend * 0.6)), Math.max(0, (gap - 2) * 0.9))
      const change = wanted < me.speed ? 12 : 2.4
      me.waiting = me.speed < 0.2 ? me.waiting + dt : 0
      me.speed += Math.max(-change * dt, Math.min(change * dt, wanted - me.speed))
      me.trail.move(me.speed * dt)
      me.spot = me.trail.at()

      me.body.position.set(me.spot.x, groundHeight(me.spot.x, me.spot.z), me.spot.z)
      me.body.rotation.y = me.spot.heading
      for (const wheel of me.wheels) wheel.rotation.x -= (me.speed * dt) / 0.25
    })
  }

  /** Fewer vehicles, for a device that is too slow. */
  thin(share: number) {
    const keep = Math.ceil(this.movers.length * share)
    for (const { body } of this.movers.splice(keep)) this.group.remove(body)
  }

  /** A bus waiting right behind you must not fill the whole screen. */
  hideAround(eye: THREE.Vector3) {
    for (const me of this.movers) me.body.visible = !circlesOf(me).some(({ x, z, r }) => Math.hypot(x - eye.x, z - eye.z) < r + 0.7)
  }

  /** Everything people should step away from. */
  heavies(): Heavy[] {
    return this.movers.map(({ spot, speed, halfWidth, nose }) => ({ ...spot, speed, halfWidth, nose }))
  }

  /** How many vehicles are this close. */
  near(x: number, z: number, reach: number) {
    return this.movers.filter(({ spot }) => Math.hypot(spot.x - x, spot.z - z) < reach).length
  }

  /** So the player can't drive or walk through traffic. */
  obstaclesNear(x: number, z: number): Obstacle[] {
    const list: Obstacle[] = []
    for (const mover of this.movers) {
      if (Math.abs(mover.spot.x - x) > 14 || Math.abs(mover.spot.z - z) > 14) continue
      for (const circle of circlesOf(mover)) list.push({ kind: 'circle', ...circle, bottom: 0, top: 2.2 })
    }
    return list
  }
}

function pickWide(options: Way[]) {
  const wide = options.filter(({ edge }) => edge.half >= WIDE_ROAD)
  const list = wide.length ? wide : options
  return list[Math.floor(Math.random() * list.length)]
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
