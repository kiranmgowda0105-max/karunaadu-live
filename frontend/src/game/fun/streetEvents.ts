import * as THREE from 'three'
import { overlap, type ObstacleGrid } from '../collisions.ts'
import type { Animal, Animals } from '../people/animals.ts'
import type { Crowd, Member } from '../people/crowd.ts'
import { onFootpath } from '../people/footpaths.ts'
import type { Sound } from '../sound.ts'
import type { Hangout } from '../street/dressRoads.ts'
import { nearestRoad, roadGap } from '../world/network.ts'
import { Rain } from './rain.ts'
import { Wedding, WEDDING_SECONDS } from './wedding.ts'

export type EventKind = 'cow' | 'rain' | 'wedding' | 'tea'
type Player = { x: number; z: number; heading: number }

const SECONDS: Record<EventKind, number> = { cow: 40, rain: 45, wedding: WEDDING_SECONDS, tea: 60 }
const PAUSE = 45

/** Small surprises on the street, one at a time. Each player sees their own. */
export class StreetEvents {
  readonly group = new THREE.Group()
  readonly rain: Rain
  current: EventKind | null = null
  private readonly wedding: Wedding
  private readonly crowd: Crowd
  private readonly animals: Animals
  private readonly hangouts: Hangout[]
  private readonly solid: ObstacleGrid
  private readonly sound: Sound
  private readonly guests: number
  private left = 0
  private wait = 25
  private bag: EventKind[] = []
  private cow: { animal: Animal; home: { x: number; z: number }; leaving: boolean } | null = null
  private drinkers: Member[] = []

  constructor(crowd: Crowd, animals: Animals, hangouts: Hangout[], solid: ObstacleGrid, sound: Sound, high: boolean) {
    this.crowd = crowd
    this.animals = animals
    this.hangouts = hangouts
    this.solid = solid
    this.sound = sound
    this.guests = high ? 7 : 4
    this.rain = new Rain(high ? 1100 : 450, high ? 24 : 9)
    this.wedding = new Wedding(crowd)
    this.group.add(this.rain.group, this.wedding.group)
  }

  /** quiet means the player is talking to someone, so nothing new starts. */
  update(dt: number, player: Player, quiet: boolean) {
    this.rain.update(dt, this.crowd.members)
    this.sound.rain(this.rain.share)
    if (!this.current) {
      this.wait -= dt
      if (this.wait > 0 || quiet) return
      if (!this.bag.length) this.bag = (['cow', 'rain', 'wedding', 'tea'] as EventKind[]).sort(() => Math.random() - 0.5)
      // If it does not fit here, try the next one in a few seconds.
      if (!this.start(this.bag.pop()!, player)) this.wait = 4
      return
    }
    this.left -= dt
    if (this.current === 'wedding') this.wedding.update(dt, player, this.sound)
    if (this.cow) {
      if (this.left < 8) this.sendCowHome()
      if (this.cow.leaving && !this.cow.animal.goal) this.left = 0
    }
    if (this.left <= 0) this.stop()
  }

  start(kind: EventKind, player: Player) {
    if (this.current) this.stop()
    const works = { cow: () => this.startCow(player), rain: () => (this.rain.on = true), wedding: () => this.wedding.start(player), tea: () => this.startTea(player) }[kind]()
    if (!works) return false
    this.current = kind
    this.left = SECONDS[kind]
    return true
  }

  stop() {
    this.rain.on = false
    this.wedding.stop()
    if (this.cow) this.animals.free(this.cow.animal)
    this.cow = null
    this.drinkers.forEach((me) => this.crowd.release(me))
    this.drinkers = []
    this.current = null
    this.wait = PAUSE
  }

  /** Cows understand horns, but take their time. */
  honk(x: number, z: number) {
    if (this.cow && Math.hypot(this.cow.animal.x - x, this.cow.animal.z - z) < 18) this.sendCowHome()
  }

  private sendCowHome() {
    if (!this.cow || this.cow.leaving) return
    this.cow.leaving = true
    this.cow.animal.goal = this.cow.home
    this.left = Math.max(this.left, 14)
    this.sound.moo()
  }

  private startCow({ x, z, heading }: Player) {
    for (const ahead of [58, 48, 70, 40]) {
      const road = nearestRoad(x - Math.sin(heading) * ahead, z - Math.cos(heading) * ahead)
      if (!road || road.gap > 1 || road.along < 16 || road.along > road.edge.length - 16) continue
      const same = -Math.sin(heading) * road.dx - Math.cos(heading) * road.dz > 0
      const stroll = { edge: road.edge, side: same ? 1 : -1, forward: true } as const
      const home = onFootpath(stroll, road.along, 1.3)
      if (roadGap(home.x, home.z) < 0.6 || this.isBlocked(home.x, home.z, 0.6)) continue
      const animal = this.animals.sendCow(home, onFootpath(stroll, road.along, -road.edge.half * 0.5))
      if (!animal) return false
      this.cow = { animal, home, leaving: false }
      return true
    }
    return false
  }

  private startTea(player: Player) {
    const near = this.hangouts
      .filter((place) => place.kind === 'tea')
      .map((place) => ({ place, far: Math.hypot(place.x - player.x, place.z - player.z) }))
      .filter(({ far }) => far > 20 && far < 100)
      .sort((a, b) => a.far - b.far)[0]
    if (!near) return false
    const { x, z } = near.place
    const spots: { x: number; z: number; heading: number }[] = []
    for (let i = 0; i < 22 && spots.length < this.guests; i++) {
      const [a, r] = [i * 2.4, 1.7 + (i % 3) * 0.55]
      const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r]
      if (roadGap(px, pz) < 0.4 || this.isBlocked(px, pz, 0.35) || spots.some((s) => Math.hypot(s.x - px, s.z - pz) < 0.75)) continue
      spots.push({ x: px, z: pz, heading: Math.atan2(px - x, pz - z) })
    }
    const people = spots.length > 2 && this.crowd.borrow(spots.length)
    if (!people) return false
    this.drinkers = people
    people.forEach((me, i) => this.crowd.send(me, { ...spots[i], pace: 1.2, pose: i % 3 ? 'drink' : 'talk', onRoad: false }))
    return true
  }

  private isBlocked(x: number, z: number, r: number) {
    return this.solid.near(x, z).some((o) => overlap(x, z, r, o) !== null)
  }
}
