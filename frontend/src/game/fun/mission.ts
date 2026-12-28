import * as THREE from 'three'
import type { Counter } from '../buildings/shopFront.ts'
import { overlap, type ObstacleGrid } from '../collisions.ts'
import type { Crowd, Guide, Member } from '../people/crowd.ts'
import type { Character, Look } from '../people/looks.ts'
import { lengthOf, routeLine } from '../route.ts'
import type { Hangout } from '../street/dressRoads.ts'
import type { Point } from '../world/network.ts'
import { makeBeacon } from './beacon.ts'
import { findCorner, findFootpath, type Direction, type Exit } from './missionPlace.ts'

/** From the server file missions.json. */
export type MissionInfo = {
  title: string; goal: string; /** What is good to know in real life. */ know?: string[]; person: string; job: string; woman: boolean
  /** The trade of a shop, or road, stop (a bus stop) or corner. */
  place: string
  steps: { hear: string; say: string }[]
  /** The last line. A mission that ends with walking has none. */
  end?: string
}
/** far: still on the way. near: get out and walk. here: close enough to talk. */
export type MissionStatus = { distance: 'far' | 'near' | 'here'; metres: number }
type Player = { x: number; z: number; walking: boolean }

const TALK = 3.2
const LEAVE = 5
const ARRIVE = 5

const LOOKS: Record<string, Look> = {
  coffee: { model: 'Business_Male_06' }, fruit: { model: 'Wood_Male_01' }, auto: { model: 'Saree_1' }, way: { model: 'Female_Adult_14' },
  bus: { model: 'Saree_4' }, medical: { model: 'Business_Female_04' }, room: { model: 'Saree_3' }, pg: { model: 'Saree_2' }, friend: { model: 'Female_Adult_15' },
}

/** The place in the 3D city where a mission happens: the person, the light above them and the way there. */
export class MissionStage {
  readonly group = new THREE.Group()
  route: Point[] = []
  actor: Member | null = null
  /** Looking at the corner, for the mission where you follow directions. */
  heading = 0
  private exits: Exit[] = []
  private following = false
  /** The corners where the player was already, so each one counts once. */
  private readonly tried = new Set<Direction>()
  private distance: MissionStatus['distance'] = 'far'
  private rethink = 0
  private readonly beacon = makeBeacon()
  private marks: { exit: Exit; mark: THREE.Group }[] = []
  private readonly crowd: Crowd
  private readonly city: { counters: Counter[]; hangouts: Hangout[]; obstacles: ObstacleGrid }
  /** Called when the player reaches one of the ends. */
  onWay: (way: Direction) => void = () => {}

  constructor(crowd: Crowd, city: MissionStage['city']) {
    this.crowd = crowd
    this.city = city
    this.group.add(this.beacon)
    this.beacon.visible = false
  }

  get status(): MissionStatus | null {
    // Rounded, so the page is not drawn again for every metre.
    return this.actor && { distance: this.distance, metres: Math.round(lengthOf(this.route) / 20) * 20 }
  }

  /** Puts the person somewhere near the player. Gives the directions that exist there. needs is one that must. */
  open(id: string, info: MissionInfo, at: { x: number; z: number }, needs: string | null = null): Direction[] {
    this.close()
    const { counters, hangouts, obstacles } = this.city
    const gap = (one: { x: number; z: number }) => Math.hypot(one.x - at.x, one.z - at.z)
    const closest = <T extends { x: number; z: number }>(list: T[]) => list.reduce<T | null>((a, b) => (!a || gap(b) < gap(a) ? b : a), null)
    const free = (x: number, z: number) => !obstacles.near(x, z).some((o) => overlap(x, z, 0.4, o))
    const guide = (x: number, z: number, heading: number, pose: Guide['pose']): Guide => ({ x, z, heading, pace: 1, pose, onRoad: false })
    let where: Guide | null = null
    // A tea shop also makes coffee.
    const trades = info.place === 'darshini' ? ['darshini', 'tea'] : [info.place]
    const counter = closest(counters.filter(({ trade }) => trades.includes(trade)))
    if (counter) where = guide(counter.x, counter.z, counter.turn + Math.PI, 'serve')
    else if (info.place === 'stop') {
      const stop = closest(hangouts.filter(({ kind }) => kind === 'bus'))
      // Beside the people who wait.
      if (stop) where = guide(stop.x + Math.cos(stop.turn) * 2.6, stop.z - Math.sin(stop.turn) * 2.6, stop.turn + Math.PI, 'rest')
    } else if (info.place === 'corner') {
      const corner = findCorner(at.x, at.z, needs)
      if (corner) {
        this.exits = corner.exits
        this.heading = corner.heading
        where = guide(corner.spot.x, corner.spot.z, corner.spot.heading, 'rest')
      }
    }
    if (!where) {
      const spot = findFootpath(at.x, at.z, free)
      where = spot ? guide(spot.x, spot.z, spot.heading, 'rest') : guide(at.x + 3, at.z, 0, 'rest')
    }
    const character: Character = { role: 'aunty', name: info.person, look: { ...LOOKS[id], female: info.woman } }
    this.actor = this.crowd.addActor(character, where, counter)
    this.beacon.position.set(where.x, 0, where.z)
    this.beacon.visible = true
    return this.exits.map(({ direction }) => direction)
  }

  close() {
    if (this.actor) this.crowd.removeActor(this.actor)
    for (const { mark } of this.marks) this.group.remove(mark)
    this.actor = null
    this.marks = []
    this.exits = []
    this.route = []
    this.following = this.finished = false
    this.distance = 'far'
    this.rethink = 0
    this.tried.clear()
    this.beacon.visible = false
  }

  /** The mission is over, but the person stays until the player leaves. */
  finish() {
    this.finished = true
    this.route = []
    this.beacon.visible = false
    for (const { mark } of this.marks) mark.visible = false
  }
  private finished = false

  /** Lights up every way on from the corner. The person's answer says which one is right. */
  follow() {
    if (this.following) return
    this.following = true
    this.beacon.visible = false
    this.route = []
    this.marks = this.exits.map((exit) => {
      const mark = makeBeacon()
      mark.position.set(exit.x, 0, exit.z)
      this.group.add(mark)
      return { exit, mark }
    })
  }

  update(dt: number, player: Player) {
    if (!this.actor || this.finished) return
    const pulse = 1 + Math.sin(performance.now() / 300) * 0.06
    if (this.following) {
      for (const { exit, mark } of this.marks) {
        mark.children[0].scale.setScalar(pulse)
        if (this.tried.has(exit.direction) || Math.hypot(exit.x - player.x, exit.z - player.z) > ARRIVE) continue
        this.tried.add(exit.direction)
        mark.visible = false
        this.onWay(exit.direction)
      }
      return
    }
    this.beacon.children[0].scale.setScalar(pulse)
    const far = Math.hypot(this.actor.x - player.x, this.actor.z - player.z)
    if (player.walking && far < (this.distance === 'here' ? LEAVE : TALK)) this.distance = 'here'
    else this.distance = far < 14 ? 'near' : 'far'
    // The light would hide the person from close by.
    this.beacon.visible = this.distance !== 'here'
    this.rethink -= dt
    if (this.rethink > 0) return
    this.rethink = 1.5
    // Within a few steps the road network only makes detours.
    this.route = this.distance === 'here' ? [] : far < 25 ? [[player.x, player.z], [this.actor.x, this.actor.z]] : routeLine(player, this.actor)
  }

  /** An answer could not reach the server, so this corner may be tried again. */
  forget(way: Direction) {
    this.tried.delete(way)
    for (const { exit, mark } of this.marks) if (exit.direction === way) mark.visible = true
  }
}
