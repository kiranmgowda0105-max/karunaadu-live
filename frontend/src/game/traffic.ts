import * as THREE from 'three'
import type { Obstacle } from './collisions.ts'
import { gapAhead, laneOf, Trail, wayAround, type Spot, type Thing } from './route.ts'
import type { Heavy } from './people/crowd.ts'
import type { VehicleKind } from './driving.ts'
import type { Character, Look } from './people/looks.ts'
import { makeAuto } from './vehicles/auto.ts'
import { makeBike } from './vehicles/bike.ts'
import { COLORS, isTaxi } from './vehicles/index.ts'
import { setRider, type VehicleModel } from './vehicles/model.ts'
import { makeScooter } from './vehicles/scooter.ts'
import { makeCar, makeCityBus, makeCycle, makeVan } from './vehicles/trafficModels.ts'
import { lightFor, signalClock } from './signals.ts'
import { EDGES, nearestRoad, type Way } from './world/network.ts'
import { groundHeight } from './world/plan.ts'

const APPEAR = [70, 170]
const LOOK_AHEAD = 18
const WIDE_ROAD = 4
/** The first eight are a good mix for phones too. */
const MIX: VehicleKind[] = ['auto', 'scooter', 'car', 'bus', 'bike', 'cycle', 'car', 'van', 'scooter', 'auto', 'car', 'bike', 'auto', 'bus', 'car', 'cycle', 'scooter', 'auto', 'bike', 'van']
/** paint is the one of vehicles/index.ts, so a vehicle keeps its colour when a player takes it. */
type Type = { models: { model: VehicleModel; paint: number; driver: Character }[]; cruise: number; halfWidth: number; nose: number; wide?: boolean }

const man = (name: string, model: string): Character => ({ role: 'uncle', name, look: { model } })
const woman = (name: string, model: string): Character => ({ role: 'student', name, look: { model, female: true, height: 0.96 } })
/** Who drives. On two wheels you can see them, so the same person gets out. */
const DRIVERS = {
  auto: man('Manju', 'Male_Adult_11'), scooter: [man('Raju', 'Male_Adult_11'), woman('Sneha', 'Female_Adult_07')],
  bike: [man('Kiccha', 'Male_Adult_09'), man('Ganesh', 'Male_Adult_20')], cycle: [man('Mohan', 'Business_Male_07'), man('Shivanna', 'Wood_Male_01')],
  car: [man('Prakash', 'Business_Male_07'), woman('Deepa', 'Female_Adult_15'), man('Naveen', 'Male_Adult_03'), man('Siddu', 'Male_Adult_15')],
  van: [man('Nagaraj', 'Wood_Male_01'), man('Santhu', 'Delivery_Male_01')], bus: man('Kumar', 'Business_Male_06'),
}
/** The furthest to the right that anyone moves over, as a share of the road's half width. */
const RIGHT_LIMIT = 1.45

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

export type Mover = {
  kind: VehicleKind
  paint: number
  driver: Character
  /** The player wants this one, so it stops. */
  held: boolean
  /** How far to the right of its lane it is, to pass something parked there. */
  shift: number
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
  private readonly counts = new Map<VehicleKind, number>()

  constructor(amount: number) {
    const auto = makeAuto()
    setRider(auto.rider, DRIVERS.auto.look)
    const two = (make: (color: number, look: Look, simple: boolean) => VehicleModel, colors: number[], drivers: Character[]) =>
      drivers.map((driver, paint) => ({ model: make(colors[paint], driver.look, true), paint, driver }))
    const types: Record<VehicleKind, Type> = {
      auto: { models: [{ model: auto, paint: 0, driver: DRIVERS.auto }], cruise: 7, halfWidth: 0.72, nose: 1.4 },
      scooter: { models: two(makeScooter, COLORS.scooter, DRIVERS.scooter), cruise: 8.4, halfWidth: 0.42, nose: 0.9 },
      bike: { models: two(makeBike, COLORS.bike, DRIVERS.bike), cruise: 9.2, halfWidth: 0.42, nose: 1 },
      cycle: { models: DRIVERS.cycle.map((driver) => ({ model: makeCycle(driver.look), paint: 0, driver })), cruise: 3.7, halfWidth: 0.32, nose: 0.85 },
      car: { models: DRIVERS.car.map((driver, paint) => ({ model: makeCar(COLORS.car[paint], isTaxi(paint)), paint, driver })), cruise: 8.8, halfWidth: 0.82, nose: 1.9 },
      van: { models: DRIVERS.van.map((driver, paint) => ({ model: makeVan(COLORS.van[paint]), paint, driver })), cruise: 7.2, halfWidth: 0.82, nose: 2.1, wide: true },
      bus: { models: [{ model: makeCityBus(), paint: 0, driver: DRIVERS.bus }], cruise: 6.6, halfWidth: 1.25, nose: 4.7, wide: true },
    }
    for (let i = 0; i < amount; i++) {
      const kind = MIX[i % MIX.length]
      const type = types[kind]
      const { model, paint, driver } = type.models[(this.counts.get(kind) ?? 0) % type.models.length]
      this.counts.set(kind, (this.counts.get(kind) ?? 0) + 1)
      const copy = copyOf(model)
      this.group.add(copy.body)
      const trail = new Trail({ edge: EDGES[0], forward: true }, 0)
      this.movers.push({
        kind, paint, driver, held: false, shift: 0, trail, ...copy, speed: 0, spot: { x: 1e6, z: 1e6, heading: 0 },
        cruise: type.cruise * (1 + ((i * 7) % 5) * 0.045),
        halfWidth: type.halfWidth, nose: type.nose, wide: type.wide ?? false, waiting: 0,
      })
    }
  }

  /** Puts a vehicle on a road that is close, but not where the player would see it appear. */
  private place(me: Mover, parked: Thing[], x: number, z: number, heading: number, closer: boolean) {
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
      if (parked.some((thing) => Math.hypot(thing.x - spot.x, thing.z - spot.z) < 4 + me.nose)) continue
      Object.assign(me, { trail, spot, speed: me.cruise * 0.6, waiting: 0, shift: 0 })
      return
    }
  }

  /** The closest one that the player could stop. */
  within(x: number, z: number, reach: number) {
    let best: { mover: Mover; gap: number } | null = null
    for (const mover of this.movers) {
      if (mover.held || Math.abs(mover.spot.x - x) > 14 || Math.abs(mover.spot.z - z) > 14) continue
      for (const c of circlesOf(mover)) {
        const gap = Math.hypot(c.x - x, c.z - z) - c.r
        if (gap < (best?.gap ?? reach)) best = { mover, gap }
      }
    }
    return best
  }

  /** A player drives this one now, so the traffic goes on with a new one somewhere else. */
  takeOut(me: Mover) {
    Object.assign(me, { held: false, speed: 0, shift: 0, spot: { x: me.spot.x + 1000, z: me.spot.z, heading: 0 } })
    me.body.visible = false
  }

  /** Is the other half of the road free, to pass something parked? */
  private canPass(me: Mover) {
    const [fx, fz] = [-Math.sin(me.spot.heading), -Math.cos(me.spot.heading)]
    return !this.movers.some((other) => {
      if (other === me || Math.cos(other.spot.heading - me.spot.heading) > -0.3) return false
      const [dx, dz] = [other.spot.x - me.spot.x, other.spot.z - me.spot.z]
      const ahead = dx * fx + dz * fz
      // A vehicle that waits for us as well does not count, or both would wait for ever.
      return ahead > -other.nose && ahead < (other.speed < 0.5 ? 12 : 38) && Math.abs(dx * fz - dz * fx) < 8
    })
  }

  /** things are people and animals, for which everyone stops. parked are vehicles that stand still, and everyone goes around those. */
  update(dt: number, things: Thing[], parked: Thing[], x: number, z: number, heading: number) {
    const now = signalClock()
    const circles = this.movers.map(circlesOf)
    this.movers.forEach((me, index) => {
      const far = Math.hypot(me.spot.x - x, me.spot.z - z)
      // Also start again somewhere else after a very long wait that nobody sees.
      if (far > 210 || (me.waiting > 45 && far > 80)) this.place(me, parked, x, z, heading, far > 5000)
      const others: Thing[] = [...things, ...parked]
      this.movers.forEach((other, otherIndex) => {
        if (other === me) return
        // At a crossing only one of the two gives way, or both would wait forever.
        const crossing = Math.abs(Math.cos(other.spot.heading - me.spot.heading)) < 0.7
        if (crossing && index < otherIndex) return
        // Someone coming towards us is in their own lane, except while they pass something. Then we wait.
        if (Math.cos(other.spot.heading - me.spot.heading) < -0.7 && (other.shift < 0.6 || me.shift > 0.6)) return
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
      const wanted = me.held ? 0 : Math.min(me.cruise * (1 - Math.min(0.6, bend * 0.6)), Math.max(0, (gap - 2) * 0.9))
      const change = wanted < me.speed ? 12 : 2.4
      me.waiting = me.speed < 0.2 ? me.waiting + dt : 0
      me.speed += Math.max(-change * dt, Math.min(change * dt, wanted - me.speed))
      me.trail.move(me.speed * dt)
      const lane = me.trail.at()
      const around = Math.min(wayAround(lane, me.halfWidth, parked, me.nose + 9 + me.speed, me.nose + 0.5), Math.max(0, me.trail.way.edge.half * RIGHT_LIMIT - me.halfWidth))
      const goal = me.shift > 0.3 || (around > 0 && this.canPass(me)) ? around : 0
      const slide = Math.min(1.9, 0.35 + me.speed * 0.4) * dt
      me.shift += Math.max(-slide, Math.min(slide, goal - me.shift))
      me.spot = { x: lane.x + Math.cos(lane.heading) * me.shift, z: lane.z - Math.sin(lane.heading) * me.shift, heading: lane.heading }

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
