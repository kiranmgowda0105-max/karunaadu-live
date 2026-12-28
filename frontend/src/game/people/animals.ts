import * as THREE from 'three'
import type { Obstacle } from '../collisions.ts'
import type { Thing } from '../route.ts'
import { groundHeight } from '../world/plan.ts'
import { loadBeast, type Beast, type Kind } from './beast.ts'
import type { Heavy } from './crowd.ts'
import { aroundCorner, findStroll, onFootpath, reachOf, type Stroll } from './footpaths.ts'
import { restWhileHidden } from '../still.ts'

type Mood = 'walk' | 'stand' | 'rest'
export type Animal = {
  kind: Kind
  root: THREE.Group
  beast: Beast | null
  x: number
  z: number
  heading: number
  hidden: boolean
  mood: Mood
  until: number
  stroll: Stroll | null
  /** Set while the street event is moving this animal. */
  goal: { x: number; z: number } | null
  busy: boolean
  along: number
  clock: number
  stride: number
  /** From 0, standing, to 1, walking. */
  pace: number
}

const SIZE = { dog: { r: 0.3, pace: 1.25, leg: 0.34 }, cow: { r: 0.62, pace: 0.6, leg: 0.72 } }

/** A few street dogs and cows. They stroll, stand, look around and graze. */
export class Animals {
  readonly group = new THREE.Group()
  readonly list: Animal[] = []
  private plan = 0

  constructor(dogs: number, cows: number) {
    for (let i = 0; i < dogs; i++) this.list.push(this.make('dog'))
    for (let i = 0; i < cows; i++) this.list.push(this.make('cow'))
  }

  private make(kind: Kind): Animal {
    const root = new THREE.Group()
    root.visible = false
    restWhileHidden(root)
    this.group.add(root)
    const me: Animal = { kind, root, beast: null, x: 1e6, z: 1e6, heading: 0, hidden: true, mood: 'stand', until: 0, stroll: null, goal: null, busy: false, along: 0, clock: Math.random() * 9, stride: 0, pace: 0 }
    loadBeast(kind).then((beast) => {
      me.beast = beast
      root.add(beast.body)
    }).catch((problem) => console.warn('An animal could not be loaded.', problem))
    return me
  }

  /** Cows are solid and drivers wait for them. */
  obstaclesNear(x: number, z: number): Obstacle[] {
    return this.list
      .filter((me) => !me.hidden && me.kind === 'cow' && Math.abs(me.x - x) < 12 && Math.abs(me.z - z) < 12)
      .flatMap((me) => [-0.4, 0.4].map((along) => ({ kind: 'circle' as const, x: me.x - Math.sin(me.heading) * along, z: me.z - Math.cos(me.heading) * along, r: 0.42, top: 1.5 })))
  }

  things(): Thing[] {
    return this.list.filter((me) => !me.hidden).map(({ x, z, kind }) => ({ x, z, r: SIZE[kind].r }))
  }

  /** Sends a cow from one place to another. It stays there until it is sent on or freed. */
  sendCow(from: { x: number; z: number }, goal: { x: number; z: number }) {
    const cow = this.list.find((me) => me.kind === 'cow' && !me.busy)
    if (!cow) return null
    Object.assign(cow, { ...from, goal, busy: true, hidden: false, mood: 'stand', heading: Math.atan2(from.x - goal.x, from.z - goal.z) })
    return cow
  }

  free(cow: Animal) {
    cow.busy = false
    cow.goal = null
    cow.mood = 'stand'
    cow.stroll = null
    cow.until = cow.clock + 20
  }

  update(dt: number, player: { x: number; z: number; heading: number }, heavies: Heavy[]) {
    this.plan -= dt
    if (this.plan <= 0) {
      this.plan = 1
      for (const me of this.list) {
        if (me.busy || (!me.hidden && Math.hypot(me.x - player.x, me.z - player.z) < 100)) continue
        const found = findStroll(player.x, player.z, 22, 80)
        if (!found) continue
        const at = onFootpath(found.stroll, found.along, 1.5)
        const behind = (at.x - player.x) * -Math.sin(player.heading) + (at.z - player.z) * -Math.cos(player.heading) < 0
        if (!me.hidden && !behind && Math.hypot(at.x - player.x, at.z - player.z) < 60) continue
        Object.assign(me, { x: at.x, z: at.z, stroll: found.stroll, along: found.along, hidden: false, heading: Math.atan2(-at.dx, -at.dz) })
      }
    }
    for (const me of this.list) {
      const far = Math.hypot(me.x - player.x, me.z - player.z)
      me.root.visible = !me.hidden && far < 100
      if (me.hidden) continue
      this.live(me, dt, heavies)
    }
  }

  private live(me: Animal, dt: number, heavies: Heavy[]) {
    me.clock += dt
    if (!me.busy && me.clock > me.until) {
      const dice = Math.random()
      me.mood = dice < 0.5 ? 'walk' : dice < 0.78 ? 'stand' : 'rest'
      me.until = me.clock + 6 + Math.random() * 12
    }
    const { pace, leg } = SIZE[me.kind]
    let speed = 0
    if (me.goal) {
      const [tx, tz] = [me.goal.x - me.x, me.goal.z - me.z]
      const far = Math.hypot(tx, tz)
      const wanted = Math.atan2(-tx, -tz)
      me.heading += Math.atan2(Math.sin(wanted - me.heading), Math.cos(wanted - me.heading)) * Math.min(1, 3 * dt)
      speed = pace * 1.5
      me.x += (tx / (far || 1)) * Math.min(far, speed * dt)
      me.z += (tz / (far || 1)) * Math.min(far, speed * dt)
      if (far < 0.1) me.goal = null
    } else if (me.mood === 'walk' && me.stroll) {
      const way = me.stroll.forward ? 1 : -1
      const target = onFootpath(me.stroll, me.along + way, 1.5)
      const [tx, tz] = [target.x - me.x, target.z - me.z]
      const far = Math.hypot(tx, tz) || 1
      const wanted = Math.atan2(-tx, -tz)
      me.heading += Math.atan2(Math.sin(wanted - me.heading), Math.cos(wanted - me.heading)) * Math.min(1, 3 * dt)
      speed = pace
      me.x += (tx / far) * Math.min(far, pace * dt)
      me.z += (tz / far) * Math.min(far, pace * dt)
      me.along += way * pace * dt
      const [from, to] = reachOf(me.stroll.edge)
      if (me.along < from || me.along > to) {
        me.stroll = aroundCorner(me.stroll)
        const [start, end] = reachOf(me.stroll.edge)
        me.along = me.stroll.forward ? start : end
      }
    }
    // Dogs trot out of the way.
    if (me.kind === 'dog') for (const v of heavies) {
      const [dx, dz] = [me.x - v.x, me.z - v.z]
      const far = Math.hypot(dx, dz)
      if (far > v.nose + 2.4 || Math.abs(v.speed) < 0.5) continue
      me.x += (dx / (far || 1)) * 5 * dt
      me.z += (dz / (far || 1)) * 5 * dt
      if (me.mood === 'rest') me.mood = 'stand'
      speed = 4
    }
    me.stride += (speed * dt * 2.1) / leg
    me.pace += ((speed ? 1 : 0) - me.pace) * Math.min(1, 6 * dt)
    // A resting animal lowers its head to sniff or graze.
    if (me.root.visible) me.beast?.pose(me.stride, me.pace, me.mood === 'rest' && !speed, me.clock, dt)
    me.root.position.set(me.x, groundHeight(me.x, me.z), me.z)
    me.root.rotation.y = me.heading
  }
}
