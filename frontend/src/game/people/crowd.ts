import * as THREE from 'three'
import type { Counter } from '../buildings/shopFront.ts'
import { inTheWay, overlap, PERSON, type Obstacle, type ObstacleGrid } from '../collisions.ts'
import { Person, type Pose } from '../person.ts'
import type { Hangout } from '../street/dressRoads.ts'
import type { Thing } from '../route.ts'
import { groundHeight } from '../world/plan.ts'
import { nearestRoad } from '../world/network.ts'
import { aroundCorner, findStroll, onFootpath, reachOf, walkable, WALK_LINE, type Stroll } from './footpaths.ts'
import { PEOPLE, SHOPKEEPERS, type Character } from './looks.ts'

const BODY = 0.28
const FORGET = 115
/** Something heavy that is moving, so people get out of its way. */
export type Heavy = { x: number; z: number; heading: number; speed: number; halfWidth: number; nose: number }

/** An actor belongs to a mission. The crowd never moves them or uses them for something else. */
type Job = 'walk' | 'group' | 'shop' | 'actor'
export type Member = {
  id: string
  character: Character
  job: Job
  person: Person
  x: number
  z: number
  heading: number
  speed: number
  height: number
  /** Far away or waiting for a place. */
  hidden: boolean
  /** The trade of the shop they stand in. */
  trade: Counter['trade'] | null
  // Only for walkers:
  stroll: Stroll | null
  along: number
  pace: number
  out: number
  crossing: number
  waited: number
  stuck: number
  /** Set while an event or a passenger needs this person: where to be, and how. */
  guide: Guide | null
}

export type Guide = { x: number; z: number; heading: number; pace: number; pose: Pose; onRoad: boolean }

type Group = { members: Member[]; place: { x: number; z: number; turn: number; kind: Hangout['kind'] | 'chat' } | null }

/** About 40 people around the player. When the player moves on, the ones left behind are used again further ahead. */
export class Crowd {
  readonly group = new THREE.Group()
  readonly members: Member[] = []
  /** The one the player is talking to. They stop and look at the player. */
  held: string | null = null
  private readonly groups: Group[] = []
  private readonly counters: Counter[]
  private readonly hangouts: Hangout[]
  private readonly keepers = new Map<Member, Counter>()
  /** Kept free for the actor of a mission. */
  private reserved: Counter | null = null
  private plan = 0
  private first = true

  /** How high the ground, or the step, is at a place. */
  private readonly floor: (x: number, z: number, from: number) => number

  constructor(amount: number, counters: Counter[], hangouts: Hangout[], floor: Crowd['floor']) {
    this.floor = floor
    this.counters = counters
    this.hangouts = hangouts
    const shops = Math.round(amount * 0.16)
    const standing = Math.round((amount * 0.32) / 3) * 3
    for (let i = 0; i < amount; i++) {
      const job: Job = i < shops ? 'shop' : i < shops + standing ? 'group' : 'walk'
      const character = job === 'shop' ? SHOPKEEPERS[i % SHOPKEEPERS.length] : PEOPLE[(i * 5) % PEOPLE.length]
      const member = this.add(`ai-${i}`, job, character)
      member.pace = character.role === 'elder' ? 0.95 : 1.3 + ((i * 7) % 6) * 0.08
      member.out = WALK_LINE + (((i * 3) % 5) - 2) * 0.14
      if (job !== 'group') continue
      const last = this.groups.at(-1)
      if (last && last.members.length < 3) last.members.push(member)
      else this.groups.push({ members: [member], place: null })
    }
  }

  private add(id: string, job: Job, character: Character) {
    const person = new Person(character.look)
    person.root.visible = false
    this.group.add(person.root)
    const member: Member = {
      id, character, job, person, x: 1e6, z: 1e6, heading: 0, speed: 0, height: 0, hidden: true, trade: null,
      stroll: null, along: 0, pace: 1, out: WALK_LINE, crossing: 0, waited: 0, stuck: 0, guide: null,
    }
    this.members.push(member)
    return member
  }

  /** Adds the person of a mission. If they stand at a counter, its shopkeeper makes room. */
  addActor(character: Character, guide: Guide, counter: Counter | null) {
    this.reserved = counter
    for (const [keeper, place] of this.keepers) {
      if (place !== counter) continue
      this.keepers.delete(keeper)
      keeper.hidden = true
      keeper.person.root.visible = false
    }
    const actor = this.add('actor', 'actor', character)
    this.send(actor, guide)
    return actor
  }

  /** Someone extra for a street scene. The crowd leaves them alone. */
  hire(character: Character, guide: Guide) {
    const actor = this.add(`scene-${this.hired++}`, 'actor', character)
    this.send(actor, guide)
    return actor
  }
  private hired = 0

  removeActor(actor: Member) {
    if (actor.id === 'actor') this.reserved = null
    this.group.remove(actor.person.root)
    this.members.splice(this.members.indexOf(actor), 1)
  }

  update(dt: number, player: { x: number; z: number; heading: number; walking: boolean }, heavies: Heavy[], solid: ObstacleGrid, view: number) {
    this.plan -= dt
    if (this.plan <= 0) {
      this.plan = 0.7
      this.placePeople(player)
    }
    for (const me of this.members) {
      if (me.hidden) continue
      const [oldX, oldZ] = [me.x, me.z]
      const held = me.id === this.held
      if (held) this.face(me, Math.atan2(me.x - player.x, me.z - player.z), dt)
      else if (me.guide) this.follow(me, me.guide, dt)
      else if (me.job === 'walk') this.stroll(me, dt, heavies)
      this.stepAside(me, dt, heavies)
      if (me.job !== 'shop' && me.job !== 'actor') this.keepOut(me, player, solid, heavies)

      const moved = Math.hypot(me.x - oldX, me.z - oldZ)
      const speed = Math.min(6, moved / Math.max(dt, 0.001))
      me.speed += (speed - me.speed) * Math.min(1, 8 * dt)
      const far = Math.hypot(me.x - player.x, me.z - player.z)
      me.person.root.visible = far < Math.min(view, 105)
      if (!me.person.root.visible) continue
      me.height += (this.floor(me.x, me.z, me.height) - me.height) * Math.min(1, 12 * dt)
      me.person.detail(far)
      me.person.draw(me.x, me.height, me.z, me.heading, me.speed < 0.08 ? 0 : me.speed, dt)
    }
  }

  /** Fewer walkers, for a device that is too slow. */
  thin(share: number) {
    let extra = Math.floor(this.members.length * (1 - share))
    for (let i = this.members.length - 1; i >= 0 && extra > 0; i--) {
      const me = this.members[i]
      if (me.job !== 'walk' || me.guide || me.id === this.held) continue
      this.group.remove(me.person.root)
      this.members.splice(i, 1)
      extra--
    }
  }

  /** Groups of people who stand together and can chat. */
  standing() {
    return this.groups.filter((crew) => crew.place && !crew.members.some((me) => me.id === this.held)).map((crew) => crew.members)
  }

  /** People on the road, so drivers stop for them. */
  onRoad(): Thing[] {
    return this.members.filter((me) => !me.hidden && (me.crossing > 0 || me.guide?.onRoad)).map(({ x, z }) => ({ x, z, r: 0.5 }))
  }

  /** How many people are this close. */
  near(x: number, z: number, reach: number) {
    return this.members.filter((me) => !me.hidden && Math.hypot(me.x - x, me.z - z) < reach).length
  }

  find(id: string | null) {
    return this.members.find((member) => member.id === id && !member.hidden) ?? null
  }

  /** The closest person you could talk to. */
  nearestTo(x: number, z: number, reach: number) {
    let best: Member | null = null
    for (const me of this.members) {
      if (me.hidden || me.guide || me.crossing > 0) continue
      const far = Math.hypot(me.x - x, me.z - z)
      if (far < reach) [best, reach] = [me, far]
    }
    return best
  }

  /** Takes some walkers out of the crowd for an event. suits chooses who fits best. */
  borrow(amount: number, suits: (character: Character) => boolean = () => true) {
    const free = this.members.filter((me) => me.job === 'walk' && !me.guide && me.id !== this.held)
    const chosen = [...free.filter((me) => suits(me.character)), ...free.filter((me) => !suits(me.character))].slice(0, amount)
    return chosen.length === amount ? chosen : null
  }

  /** Someone new arrives, such as a driver who gets out. The walker who is furthest away becomes this person, so there are never more. */
  enter(character: Character, at: { x: number; z: number }, guide: Guide) {
    const far = (me: Member) => (me.hidden ? 1e9 : Math.hypot(me.x - at.x, me.z - at.z))
    const me = this.members.filter((each) => each.job === 'walk' && !each.guide && each.id !== this.held).sort((a, b) => far(b) - far(a))[0]
    if (!me) return null
    this.group.remove(me.person.root)
    me.character = character
    me.person = new Person(character.look)
    this.group.add(me.person.root)
    this.send(me, guide)
    this.put(me, at.x, at.z, guide.heading, guide.pose)
    return me
  }

  /** Puts a borrowed person straight at their place. */
  send(me: Member, guide: Guide) {
    me.guide = guide
    me.stroll = null
    me.crossing = 0
    this.put(me, guide.x, guide.z, guide.heading, guide.pose)
  }

  /** The person walks on along the nearest footpath, as part of the crowd again. */
  release(me: Member) {
    me.guide = null
    me.person.pose = 'rest'
    const road = nearestRoad(me.x, me.z)
    if (road && me.job === 'walk') {
      const left = (me.x - road.x) * road.dz - (me.z - road.z) * road.dx > 0
      const stroll: Stroll = { edge: road.edge, side: left ? 1 : -1, forward: Math.random() < 0.5 }
      const [from, to] = reachOf(road.edge)
      if (walkable(stroll)) {
        me.stroll = stroll
        me.along = Math.min(to, Math.max(from, road.along))
        return
      }
    }
    me.hidden = true
    me.person.root.visible = false
  }

  private follow(me: Member, guide: Guide, dt: number) {
    const [dx, dz] = [guide.x - me.x, guide.z - me.z]
    const far = Math.hypot(dx, dz)
    if (far > 0.5) this.face(me, Math.atan2(-dx, -dz), dt)
    else this.face(me, guide.heading, dt)
    if (far < 0.03) return
    const step = Math.min(far, guide.pace * dt)
    me.x += (dx / far) * step
    me.z += (dz / far) * step
  }

  private stroll(me: Member, dt: number, heavies: Heavy[]) {
    if (!me.stroll) return
    const [from, to] = reachOf(me.stroll.edge)
    const way = me.stroll.forward ? 1 : -1
    let target = onFootpath(me.stroll, me.along + way * 1.4, me.out)
    if (me.crossing > 0) {
      // Cross only when nothing is coming.
      target = onFootpath(me.stroll, me.along, me.out)
      const starting = Math.hypot(target.x - me.x, target.z - me.z) > me.stroll.edge.half * 2 + 2
      const danger = heavies.some((v) => Math.abs(v.speed) > 0.8 && Math.hypot(v.x - me.x, v.z - me.z) < 5 + Math.abs(v.speed) * 1.8)
      if (starting && danger && me.waited < 14) {
        me.waited += dt
        this.face(me, Math.atan2(me.x - target.x, me.z - target.z), dt)
        return
      }
      if (Math.hypot(target.x - me.x, target.z - me.z) < 0.6) {
        me.crossing = 0
        me.waited = 0
      }
    }
    const [tx, tz] = [target.x - me.x, target.z - me.z]
    const far = Math.hypot(tx, tz)
    this.face(me, Math.atan2(-tx, -tz), dt)
    const step = Math.min(far, me.pace * (me.crossing > 0 ? 1.35 : 1) * dt)
    me.x += (tx / (far || 1)) * step
    me.z += (tz / (far || 1)) * step
    if (me.crossing > 0) return
    // Follow the path only as fast as we really get there, so nobody is left behind by their own target.
    if (far < 2.4) {
      me.along += way * me.pace * dt
      me.stuck = 0
    } else if ((me.stuck += dt) > 3.5) {
      me.stroll = { ...me.stroll, forward: !me.stroll.forward }
      me.along = Math.min(to, Math.max(from, me.along - way * 3))
      me.stuck = 0
    }
    if (me.along < from || me.along > to) {
      me.along = Math.min(to, Math.max(from, me.along))
      const other: Stroll = { ...me.stroll, side: me.stroll.side === 1 ? -1 : 1 }
      if (Math.random() < 0.3 && this.canStandAt(other, me.along)) {
        me.stroll = other
        me.crossing = 1
      } else {
        me.stroll = aroundCorner(me.stroll)
        const [start, end] = reachOf(me.stroll.edge)
        me.along = me.stroll.forward ? start : end
      }
    }
  }

  private canStandAt(stroll: Stroll, along: number) {
    const { x, z } = onFootpath(stroll, along)
    return groundHeight(x, z) > 0.12
  }

  private face(me: Member, heading: number, dt: number) {
    me.heading += Math.atan2(Math.sin(heading - me.heading), Math.cos(heading - me.heading)) * Math.min(1, 7 * dt)
  }

  /** Someone in the path of a vehicle hops to the closer side. */
  private stepAside(me: Member, dt: number, heavies: Heavy[]) {
    for (const v of heavies) {
      const [dx, dz] = [me.x - v.x, me.z - v.z]
      if (Math.abs(dx) > 22 || Math.abs(dz) > 22 || Math.abs(v.speed) < 0.6) continue
      const way = Math.sign(v.speed)
      const [fx, fz] = [-Math.sin(v.heading) * way, -Math.cos(v.heading) * way]
      const ahead = dx * fx + dz * fz
      const side = dx * -fz + dz * fx
      const room = v.halfWidth + 0.85
      if (ahead < -v.nose || ahead > v.nose + 1.5 + Math.abs(v.speed) * 1.1 || Math.abs(side) > room) continue
      const hop = Math.min(room - Math.abs(side), 5.5 * dt) * (side < 0 ? -1 : 1)
      me.x += -fz * hop
      me.z += fx * hop
    }
  }

  /** Nobody walks through walls, vehicles or the player. */
  private keepOut(me: Member, player: { x: number; z: number; walking: boolean }, solid: ObstacleGrid, heavies: Heavy[]) {
    const push = (o: Obstacle, r: number) => {
      const out = overlap(me.x, me.z, r, o)
      if (!out) return
      me.x += out.x * out.depth
      me.z += out.z * out.depth
    }
    if ((me.job === 'walk' && !me.guide) || heavies.some((v) => Math.hypot(v.x - me.x, v.z - me.z) < 6)) for (const o of solid.near(me.x, me.z)) if (inTheWay(o, me.height, PERSON)) push(o, BODY)
    for (const v of heavies) {
      if (Math.abs(v.x - me.x) > 9 || Math.abs(v.z - me.z) > 9) continue
      for (let along = -v.nose + v.halfWidth; along <= v.nose; along += v.halfWidth) {
        push({ kind: 'circle', x: v.x - Math.sin(v.heading) * along, z: v.z - Math.cos(v.heading) * along, r: v.halfWidth }, BODY + 0.12)
      }
    }
    if (player.walking) push({ kind: 'circle', x: player.x, z: player.z, r: 0.3 }, BODY)
    if (me.job === 'walk' && !me.guide) for (const other of this.members) {
      if (other !== me && !other.hidden && Math.abs(other.x - me.x) < 1 && Math.abs(other.z - me.z) < 1) push({ kind: 'circle', x: other.x, z: other.z, r: 0.24 }, BODY)
    }
  }

  // --- Deciding who stands where

  private placePeople(player: { x: number; z: number; heading: number }) {
    const gap = (at: { x: number; z: number }) => Math.hypot(at.x - player.x, at.z - player.z)
    // New people appear out of sight: far away, or behind the player. At the very start, anywhere.
    const unseen = (at: { x: number; z: number }) =>
      this.first || gap(at) > 70 || (gap(at) > 12 && (at.x - player.x) * -Math.sin(player.heading) + (at.z - player.z) * -Math.cos(player.heading) < 0)

    // The owner of a PG comes first, because there are only a few of them and people go there to ask for a room.
    const wait = (counter: Counter) => gap(counter) - (counter.trade === 'pg' ? 30 : 0)
    const free = this.counters
      .filter((counter) => gap(counter) < 95 && counter !== this.reserved && ![...this.keepers.values()].includes(counter))
      .sort((a, b) => wait(a) - wait(b))
    for (const me of this.members) {
      if (me.job !== 'shop' || me.id === this.held) continue
      const mine = this.keepers.get(me)
      // A shop in plain sight has to wait. The others do not wait for it.
      const next = free.find((counter) => unseen(counter) || gap(counter) > 40)
      if (mine && (gap(mine) < 45 || !next || wait(next) > gap(mine) - 20)) continue
      if (!next) {
        if (mine && gap(mine) > FORGET) me.hidden = true
        continue
      }
      free.splice(free.indexOf(next), 1)
      this.keepers.set(me, next)
      this.put(me, next.x, next.z, next.turn + Math.PI, 'serve')
      me.trade = next.trade
    }

    for (const crew of this.groups) {
      if (crew.members.some((me) => me.id === this.held)) continue
      if (crew.place && gap(crew.place) < FORGET) continue
      const taken = new Set(this.groups.map((other) => other.place))
      const hangout = this.hangouts.find((place) => gap(place) < 100 && unseen(place) && ![...taken].some((t) => t && Math.hypot(t.x - place.x, t.z - place.z) < 1))
      const index = this.groups.indexOf(crew)
      const spot = index % 4 !== 3 && hangout ? hangout : this.chatPlace(player, unseen)
      if (!spot) {
        crew.members.forEach((me) => (me.hidden = true))
        crew.place = null
        continue
      }
      crew.place = { ...spot }
      crew.members.forEach((me, i) => this.standInGroup(me, i, crew.place!))
    }

    for (const me of this.members) {
      if (me.job !== 'walk' || me.guide || me.id === this.held || (!me.hidden && gap(me) < FORGET)) continue
      const found = findStroll(player.x, player.z, this.first ? 8 : 25, 100)
      if (!found) continue
      const at = onFootpath(found.stroll, found.along, me.out)
      if (!unseen(at)) continue
      me.stroll = found.stroll
      me.along = found.along
      me.crossing = 0
      this.put(me, at.x, at.z, Math.atan2(-at.dx, -at.dz) + (found.stroll.forward ? 0 : Math.PI), 'rest')
    }
    this.first = false
  }

  /** After a jump to another area, everyone may appear anywhere at once. */
  restart() {
    this.first = true
    this.plan = 0
    for (const me of this.members) if (me.job !== 'actor') me.hidden = true
    for (const crew of this.groups) crew.place = null
    this.keepers.clear()
  }

  private chatPlace(player: { x: number; z: number }, unseen: (at: { x: number; z: number }) => boolean) {
    const found = findStroll(player.x, player.z, this.first ? 7 : 30, 90)
    if (!found) return null
    const at = onFootpath(found.stroll, found.along, 1.75)
    return unseen(at) ? { x: at.x, z: at.z, turn: 0, kind: 'chat' as const } : null
  }

  private standInGroup(me: Member, i: number, place: NonNullable<Group['place']>) {
    if (place.kind === 'bus') {
      // In a loose line, looking at the road.
      const across = (i - 1) * 1.15
      this.put(me, place.x + Math.cos(place.turn) * across, place.z - Math.sin(place.turn) * across, place.turn + Math.PI + (i - 1) * 0.35, (['phone', 'rest', 'listen'] as const)[i])
      return
    }
    const a = place.turn + (i / 3) * Math.PI * 2 + 0.5
    const [x, z] = [place.x + Math.sin(a) * 0.62, place.z + Math.cos(a) * 0.62]
    this.put(me, x, z, Math.atan2(x - place.x, z - place.z), place.kind === 'tea' ? 'drink' : (['talk', 'listen', 'talk'] as const)[i])
  }

  private put(me: Member, x: number, z: number, heading: number, pose: Pose) {
    Object.assign(me, { x, z, heading, speed: 0, hidden: false, height: this.floor(x, z, 0.2) })
    me.person.pose = pose
  }
}
