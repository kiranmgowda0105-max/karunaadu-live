import * as THREE from 'three'
import { ModelBuilder } from '../modelBuilder.ts'
import type { Crowd, Member } from '../people/crowd.ts'
import { Trail, type Spot } from '../route.ts'
import type { Sound } from '../sound.ts'
import { nearestRoad, type Way } from '../world/network.ts'
import { PATCHES } from '../world/patches.ts'
import { groundHeight } from '../world/plan.ts'

const PACE = 0.75
export const WEDDING_SECONDS = 70
/** The whole walk stays at least 120 metres from any place of worship on our map. */
const KEEP_AWAY = 120 + PACE * WEDDING_SECONDS
const WORSHIP = PATCHES.flatMap((patch) => patch.buildings)
  .filter(({ kind }) => ['hindu', 'christian', 'muslim', 'jain', 'sikh', 'buddhist'].includes(kind))
  .map(({ outline }) => outline[0])
/** Metres ahead and metres to the right: two drummers, the couple, someone with the big umbrella, then friends. */
const PLACES = [[2.6, -0.6], [2.6, 0.6], [0, -0.38], [0, 0.38], [-0.75, 0], [-2.2, -0.7], [-2.4, 0.6], [-3.6, 0]]
const BEAT = [1, 0, 0, 1, 0, 0, 1, 0]

/** A small wedding procession that walks slowly in the left lane. Traffic waits behind it. */
export class Wedding {
  readonly group = new THREE.Group()
  private readonly crowd: Crowd
  private readonly umbrella: THREE.Mesh
  private readonly drums: THREE.Mesh[]
  private people: Member[] = []
  private trail: Trail | null = null
  private beat = 0

  constructor(crowd: Crowd) {
    this.crowd = crowd
    const gold = 0xf2c14e
    const umbrella = new ModelBuilder().rod(0, 1.45, 0, 0.025, 2.9, gold)
      .add(new THREE.ConeGeometry(1.05, 0.5, 14), 0, 2.85, 0, 0xb5302a).add(new THREE.CylinderGeometry(1.06, 1.06, 0.14, 14, 1, true), 0, 2.56, 0, gold).ball(0, 3.16, 0, 0.08, gold)
    for (let i = 0; i < 14; i++) umbrella.ball(Math.cos((i / 14) * 6.283) * 1.05, 2.46, Math.sin((i / 14) * 6.283) * 1.05, 0.045, 0xf2933c)
    this.umbrella = umbrella.build()
    const drum = new ModelBuilder().rod(0, 0, 0, 0.17, 0.5, 0xb5302a, { rz: Math.PI / 2 }, 14).rod(0, 0, 0, 0.175, 0.44, 0x8a4a2c, { rz: Math.PI / 2 }, 14).rod(0, 0, 0, 0.155, 0.53, 0xf6ead2, { rz: Math.PI / 2 }, 14).build()
    this.drums = [drum, drum.clone()]
    this.group.add(this.umbrella, ...this.drums)
    this.group.visible = false
  }

  start(player: { x: number; z: number; heading: number }) {
    for (let tries = 0; tries < 16; tries++) {
      const angle = player.heading + (Math.random() - 0.5) * 1.2
      const far = 60 + Math.random() * 45
      const road = nearestRoad(player.x - Math.sin(angle) * far, player.z - Math.cos(angle) * far)
      if (!road || road.edge.half < 3 || road.edge.length < 45) continue
      if (WORSHIP.some(([x, z]) => Math.hypot(x - road.x, z - road.z) < KEEP_AWAY)) continue
      const way: Way = { edge: road.edge, forward: road.edge.oneway || Math.random() < 0.5 }
      const people = this.crowd.borrow(PLACES.length, festive) ?? this.crowd.borrow(5, festive)
      if (!people) return false
      this.trail = new Trail(way, Math.max(5, (way.forward ? road.along : road.edge.length - road.along) - 8))
      this.people = people
      const spots = this.spots()
      people.forEach((me, i) => this.crowd.send(me, { ...spots[i], pace: PACE * 2, pose: 'rest', onRoad: true }))
      this.group.visible = true
      return true
    }
    return false
  }

  stop() {
    this.people.forEach((me) => this.crowd.release(me))
    this.people = []
    this.trail = null
    this.group.visible = false
  }

  /** Returns where the music is. */
  update(dt: number, player: { x: number; z: number }, sound: Sound) {
    if (!this.trail) return
    this.trail.move(PACE * dt)
    const spots = this.spots()
    this.people.forEach((me, i) => me.guide && Object.assign(me.guide, spots[i]))
    const bearer = this.people[4]
    this.umbrella.position.set(bearer.x - Math.sin(bearer.heading) * 0.45, bearer.height, bearer.z - Math.cos(bearer.heading) * 0.45)
    this.drums.forEach((drum, i) => {
      const me = this.people[i]
      drum.position.set(me.x - Math.sin(me.heading) * 0.3, groundHeight(me.x, me.z) + 1.0, me.z - Math.cos(me.heading) * 0.3)
      drum.rotation.y = me.heading
    })
    const before = Math.floor(this.beat)
    this.beat += dt * 5.2
    if (Math.floor(this.beat) === before) return
    const loud = Math.max(0, 1 - Math.hypot(player.x - bearer.x, player.z - bearer.z) / 90) ** 2
    if (loud > 0.02) sound.drum(BEAT[Math.floor(this.beat) % 8] === 1, loud)
  }

  private spots(): Spot[] {
    const middle = this.trail!
    return PLACES.map(([ahead, right], i) => {
      const spot = middle.at(ahead + 4)
      // Friends dance a little from side to side.
      const dance = i > 4 ? Math.sin(this.beat * 0.6 + i) * 0.25 : 0
      const reach = right + dance
      return { x: spot.x + Math.cos(spot.heading) * reach, z: spot.z - Math.sin(spot.heading) * reach, heading: spot.heading }
    })
  }
}

/** Sarees, veshtis and the long kurta suit a wedding best. */
const festive = ({ look }: Member['character']) => /^(Saree|Veshti|Male_Adult_15)/.test(look.model)
