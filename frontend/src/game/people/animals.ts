import * as THREE from 'three'
import type { Obstacle } from '../collisions.ts'
import { ModelBuilder } from '../modelBuilder.ts'
import type { Thing } from '../route.ts'
import { groundHeight } from '../world/plan.ts'
import type { Heavy } from './crowd.ts'
import { aroundCorner, findStroll, onFootpath, reachOf, type Stroll } from './footpaths.ts'

type Kind = 'dog' | 'cow'
type Mood = 'walk' | 'stand' | 'rest'
export type Animal = {
  kind: Kind
  root: THREE.Group
  body: THREE.Group
  head: THREE.Group
  tail: THREE.Group
  legs: THREE.Group[]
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
}

const SIZE = { dog: { r: 0.3, pace: 1.25, leg: 0.34 }, cow: { r: 0.62, pace: 0.6, leg: 0.72 } }

/** A few street dogs and cows. They stroll, stand, look around and lie down for a rest. */
export class Animals {
  readonly group = new THREE.Group()
  readonly list: Animal[] = []
  private plan = 0

  constructor(dogs: number, cows: number) {
    const coats = [[0xb98352, 0xf0dcc0], [0x3a2f2b, 0xd9c2a0], [0xe9dcc6, 0xb07a4a]]
    for (let i = 0; i < dogs; i++) this.list.push(this.make('dog', coats[i % 3]))
    const hides = [[0xf0e6d6, 0xd8c9b4], [0x9a6242, 0xe9dcc6]]
    for (let i = 0; i < cows; i++) this.list.push(this.make('cow', hides[i % 2]))
  }

  private make(kind: Kind, [coat, light]: number[]): Animal {
    const [root, body, head, tail] = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()]
    const legs: THREE.Group[] = []
    const dark = 0x2a2220
    const at = (parent: THREE.Object3D, part: THREE.Object3D, x: number, y: number, z: number) => {
      part.position.set(x, y, z)
      parent.add(part)
    }
    if (kind === 'dog') {
      body.add(new ModelBuilder().rounded(0, 0.45, 0, 0.21, 0.23, 0.58, coat, 0.1).rounded(0, 0.43, -0.2, 0.2, 0.25, 0.22, light, 0.09).rounded(0, 0.53, -0.29, 0.13, 0.22, 0.14, coat, 0.05, { rx: 0.6 }).build())
      const face = new ModelBuilder().rounded(0, 0.02, -0.02, 0.17, 0.16, 0.19, coat, 0.07).rounded(0, -0.02, -0.15, 0.09, 0.08, 0.15, light, 0.035).ball(0, 0, -0.225, 0.02, dark)
      for (const s of [-1, 1]) face.add(new THREE.ConeGeometry(0.045, 0.12, 6), s * 0.065, 0.12, 0.02, coat, { rz: s * -0.25 }).ball(s * 0.05, 0.045, -0.105, 0.014, dark)
      head.add(face.build())
      at(body, head, 0, 0.66, -0.36)
      tail.add(new ModelBuilder().rod(0, 0.12, 0.03, 0.022, 0.26, coat, { rx: 0.3 }).build())
      at(body, tail, 0, 0.52, 0.28)
    } else {
      body.add(new ModelBuilder().rounded(0, 1.02, 0, 0.62, 0.66, 1.42, coat, 0.24).ball(0, 1.36, -0.46, 0.2, coat).rounded(0, 1.12, -0.74, 0.34, 0.5, 0.42, coat, 0.14, { rx: 0.7 }).rounded(0, 0.78, -0.62, 0.1, 0.34, 0.34, light, 0.04).ball(0, 0.68, 0.36, 0.13, 0xe0a898).build())
      const face = new ModelBuilder().rounded(0, 0, -0.1, 0.27, 0.27, 0.44, coat, 0.1).rounded(0, -0.05, -0.33, 0.2, 0.17, 0.14, light, 0.06).ball(-0.05, -0.03, -0.4, 0.018, dark).ball(0.05, -0.03, -0.4, 0.018, dark)
      for (const s of [-1, 1]) {
        face.rounded(s * 0.21, 0.06, 0.04, 0.19, 0.1, 0.05, coat, 0.022, { rz: s * -0.35 }).ball(s * 0.125, 0.055, -0.14, 0.026, dark)
        // Painted horns, as for a festival.
        face.add(new THREE.ConeGeometry(0.035, 0.24, 7), s * 0.11, 0.22, 0.05, s > 0 ? 0xd2483f : 0x2f7d8a, { rz: s * -0.45, rx: 0.15 })
      }
      face.add(new THREE.TorusGeometry(0.19, 0.022, 6, 18), 0, -0.05, 0.12, 0xf2a03c, { rx: 0.4 })
      head.add(face.build())
      at(body, head, 0, 1.38, -0.92)
      tail.add(new ModelBuilder().rod(0, -0.34, 0.02, 0.02, 0.7, coat, { rx: 0.06 }).ball(0, -0.72, 0.04, 0.05, dark).build())
      at(body, tail, 0, 1.26, 0.7)
    }
    const { leg } = SIZE[kind]
    const [w, l, r] = kind === 'dog' ? [0.07, 0.21, 0.032] : [0.19, 0.5, 0.075]
    for (const [x, z] of [[-w, -l], [w, -l], [-w, l], [w, l]]) {
      const part = new THREE.Group()
      part.add(new ModelBuilder().rod(0, -leg / 2 + 0.02, 0, r, leg, coat).rod(0, -leg + 0.03, 0, r * 1.15, 0.06, kind === 'dog' ? light : dark).build())
      at(root, part, x, leg, z)
      legs.push(part)
    }
    root.add(body)
    root.visible = false
    this.group.add(root)
    return { kind, root, body, head, tail, legs, x: 1e6, z: 1e6, heading: 0, hidden: true, mood: 'stand', until: 0, stroll: null, goal: null, busy: false, along: 0, clock: Math.random() * 9, stride: 0 }
  }

  /** Cows are solid and drivers wait for them. */
  obstaclesNear(x: number, z: number): Obstacle[] {
    return this.list
      .filter((me) => !me.hidden && me.kind === 'cow' && Math.abs(me.x - x) < 12 && Math.abs(me.z - z) < 12)
      .flatMap((me) => [-0.4, 0.4].map((along) => ({ kind: 'circle' as const, x: me.x - Math.sin(me.heading) * along, z: me.z - Math.cos(me.heading) * along, r: 0.42 })))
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
    const swing = speed ? 0.42 : 0
    me.legs.forEach((part, i) => {
      const goal = me.mood === 'rest' && !speed ? (i < 2 ? 1.45 : -1.45) : Math.sin(me.stride + (i === 0 || i === 3 ? 0 : Math.PI)) * swing
      part.rotation.x += (goal - part.rotation.x) * Math.min(1, 6 * dt)
    })
    const down = me.mood === 'rest' && !speed ? -leg * 0.8 : 0
    me.body.position.y += (down - me.body.position.y) * Math.min(1, 3 * dt)
    me.legs.forEach((part) => (part.position.y += (leg + down - part.position.y) * Math.min(1, 3 * dt)))
    me.head.rotation.y = Math.sin(me.clock * 0.5) * 0.4
    // A standing cow chews. A walking animal nods.
    me.head.rotation.x = me.kind === 'cow' && me.mood !== 'walk' ? -0.35 + Math.sin(me.clock * 4) * 0.03 : Math.sin(me.stride * 2) * 0.05
    me.tail.rotation.z = Math.sin(me.clock * (me.kind === 'dog' ? 9 : 1.6)) * (me.kind === 'dog' ? 0.55 : 0.3)
    me.root.position.set(me.x, groundHeight(me.x, me.z), me.z)
    me.root.rotation.y = me.heading
  }
}
