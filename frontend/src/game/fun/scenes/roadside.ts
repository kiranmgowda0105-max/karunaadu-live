import type { Member } from '../../people/crowd.ts'
import { onFootpath, walkable, type Stroll } from '../../people/footpaths.ts'
import { nearestRoad, type OnRoad } from '../../world/network.ts'
import { groundHeight, KERB, stopOnRoad } from '../../world/plan.ts'
import { Scene, type Player, type Spot } from './scene.ts'

/** A scene at the kerb of a road. along counts metres in the direction of the traffic on that side. */
abstract class Roadside extends Scene {
  protected road!: OnRoad
  protected side: 1 | -1 = 1

  /** Free places on the footpath, all of them along and out from the same point of a road. */
  protected findKerb(player: Player, places: [along: number, out: number][], suits: (at: { x: number; z: number }) => boolean, narrow: number) {
    for (let tries = 0; tries < 60; tries++) {
      const angle = Math.random() * Math.PI * 2
      const far = 22 + Math.random() * 55
      const road = nearestRoad(player.x + Math.cos(angle) * far, player.z + Math.sin(angle) * far)
      if (!road || !suits(road) || road.edge.half < narrow || road.along < 17 || road.along > road.edge.length - 17) continue
      this.road = road
      this.side = Math.random() < 0.5 && !road.edge.oneway ? -1 : 1
      const stroll: Stroll = { edge: road.edge, side: this.side, forward: true }
      if (!walkable(stroll)) continue
      this.centre = this.kerb(0, 1)
      if (Math.hypot(this.centre.x - player.x, this.centre.z - player.z) < 14) continue
      if (places.every(([along, out]) => {
        const { x, z } = this.kerb(along, out)
        return groundHeight(x, z) >= KERB && !this.blocked(x, z, 0.36)
      })) return true
    }
    return false
  }

  /** Looks at the road. */
  protected kerb(along: number, out: number): Spot {
    const { edge } = this.road
    const { x, z } = onFootpath({ edge, side: this.side, forward: true }, this.road.along + along * this.side, out)
    const middle = onFootpath({ edge, side: this.side, forward: true }, this.road.along + along * this.side, -edge.half)
    return { x, z, heading: Math.atan2(x - middle.x, z - middle.z) }
  }

  protected face(a: Member, b: Member) {
    this.look(a, b)
    this.look(b, a)
  }
}

/** Two drivers stand at the kerb, shout and wave their hands. Nobody touches anybody. Then tea arrives. */
export class Fight extends Roadside {
  readonly kind = 'fight'
  readonly learn = 'slang-adjust'
  private readonly parked = [0, 1].map(() => `s${crypto.getRandomValues(new Uint32Array(2)).join('')}`)

  open(player: Player, suits: (at: { x: number; z: number }) => boolean) {
    if (!this.findKerb(player, [[-0.7, 0.75], [0.7, 0.75], [-2, 1.9], [2, 1.9], [4.5, 1.7]], (at) => suits(at) && !this.parts.garage.claims().some((other) => Math.hypot(other.x - at.x, other.z - at.z) < 13), 3.2)) return false
    this.hire('Santhosh', this.kerb(0.7, 0.75), 'argue')
    this.hire('Suresh', this.kerb(-0.7, 0.75), 'argue')
    this.hire('Mangala', this.kerb(4.5, 1.7), 'drink')
    this.hire('Ramaiah', this.kerb(2, 1.9), 'listen')
    if (this.parts.high) this.hire('Priya', this.kerb(-2, 1.9), 'phone')
    const [a, b] = this.cast
    // An auto and the car behind it, nose to tail and a little crooked. They are normal vehicles, so traffic goes around.
    ;(['auto', 'car'] as const).forEach((kind, i) => {
      const { x, z } = this.kerb(i ? -2.6 : 1.4, -1.3)
      const road = this.road.edge
      const way = Math.atan2(-this.road.dx, -this.road.dz) + (this.side === 1 ? 0 : Math.PI)
      const left = (road.half - 1.25) / road.half
      const lane = stopOnRoad(x, z, way, road.oneway ? left / 2 + 0.5 : left)
      this.parts.garage.put({ id: this.parked[i], kind, paint: i ? 3 : 0, ...lane, heading: lane.heading + (i ? -0.12 : 0.1) })
    })
    this.face(a, b)
    return true
  }

  close() {
    for (const id of this.parked) this.parts.garage.remove(id)
    super.close()
  }

  protected *acts() {
    const [a, b, seller, elder] = this.cast
    yield 1
    while (true) {
      a.person.pose = b.person.pose = 'argue'
      yield* this.say(b, 'fight-light', 'argue')
      yield* this.say(a, 'fight-first', 'argue')
      yield* this.say(b, 'slang-watch', 'argue')
      this.parts.sound.horn('auto')
      yield* this.say(a, 'slang-head', 'argue')
      yield* this.say(b, 'fight-first', 'argue')
      this.go(seller, this.kerb(0, 1.75), 1.5)
      yield 2.6
      seller.person.pose = 'calm'
      yield* this.say(seller, 'fight-calm', 'calm')
      a.person.pose = 'listen'
      yield* this.say(elder, 'slang-adjust', 'calm')
      b.person.pose = 'listen'
      yield* this.say(b, 'fight-ok')
      a.person.pose = b.person.pose = seller.person.pose = 'drink'
      this.parts.sound.clink(this.loud)
      yield 1
      yield* this.say(seller, 'slang-oota')
      yield* this.say(a, 'slang-sakkath', 'cheer')
      a.person.pose = 'drink'
      yield 9
      this.go(seller, this.kerb(4.5, 1.7))
      yield 4
    }
  }
}

/** Four or five people with the latest news and a coffee split into two. */
export class TeaStall extends Roadside {
  readonly kind = 'tea'
  readonly learn = 'slang-bytwo'

  open(player: Player, suits: (at: { x: number; z: number }) => boolean) {
    const { hangouts, crowd, high } = this.parts
    for (const { x, z, turn } of hangouts.filter((place) => place.kind === 'tea' && suits(place)).sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z)).slice(0, 3)) {
      this.centre = { x, z, heading: turn }
      const free: Spot[] = []
      for (let i = 0; i < 24 && free.length < (high ? 6 : 4); i++) {
        const [angle, r] = [i * 2.4, 1.1 + (i % 4) * 0.4]
        const at = { x: x + Math.cos(angle) * r, z: z + Math.sin(angle) * r }
        const taken = [...free, ...crowd.members.filter((me) => !me.hidden)].some((other) => Math.hypot(other.x - at.x, other.z - at.z) < 0.72)
        if (taken || groundHeight(at.x, at.z) < KERB || this.blocked(at.x, at.z, 0.34)) continue
        free.push({ ...at, heading: Math.atan2(at.x - x, at.z - z) })
      }
      if (free.length < 4) continue
      const names = ['Manjunath', 'Kamalamma', 'Suresh', 'Deepa', 'Ramaiah', 'Arjun']
      free.forEach((spot, i) => this.hire(names[i], spot, i % 3 ? 'drink' : 'listen'))
      return true
    }
    return false
  }

  protected *acts() {
    const [gossip, aunty, clerk, friend] = this.cast
    yield 1
    while (true) {
      yield* this.say(gossip, 'slang-whatsup', 'wave')
      yield* this.say(clerk, 'slang-bytwo')
      this.parts.sound.clink(this.loud)
      yield 1.5
      yield* this.say(gossip, 'tea-news')
      yield* this.say(clerk, 'tea-really')
      yield* this.say(aunty, 'tea-rent', 'argue')
      yield* this.say(clerk, 'slang-tension', 'calm')
      this.parts.sound.clink(this.loud)
      yield 2
      if (this.far(this.centre) < 14) {
        this.look(friend, this.player)
        yield* this.say(friend, 'slang-sit', 'wave')
      }
      yield 2
      yield* this.say(gossip, 'slang-coming', 'phone')
      this.parts.sound.clink(this.loud)
      yield 6
    }
  }
}

const COW_STAYS = 75
const HORNS_NEEDED = 3

/** A cow stands in the road. Everybody has an opinion about it. The cow has none. */
export class Cow extends Roadside {
  readonly kind = 'cow'
  readonly learn = 'cow-move'
  private horns = 0
  private animal: ReturnType<Scene['parts']['animals']['sendCow']> = null
  private leaving = false

  open(player: Player, suits: (at: { x: number; z: number }) => boolean) {
    if (!this.findKerb(player, [[0, 0.6], [1.3, 0.9], [-1.4, 0.9], [2.4, 1.9]], suits, 2.6)) return false
    this.animal = this.parts.animals.sendCow(this.kerb(0, 1.2), this.kerb(0, -this.road.edge.half * 0.5))
    if (!this.animal) return false
    this.hire('Geetha', this.kerb(0, 0.6), 'calm')
    this.hire('Shivu', this.kerb(-1.4, 0.9), 'argue')
    this.hire('Nikhil', this.kerb(1.3, 0.9), 'phone')
    this.hire('Ayesha', this.kerb(2.4, 1.9), 'cheer')
    return true
  }

  close() {
    if (this.animal) this.parts.animals.free(this.animal)
    super.close()
  }

  /** It hears you. It just needs a moment, and two more horns. */
  honk() {
    if (!this.animal || this.leaving) return
    this.parts.sound.moo()
    if (++this.horns >= HORNS_NEEDED) this.leave()
  }

  private leave() {
    this.leaving = true
    this.animal!.goal = this.kerb(0, 1.6)
    this.go(this.cast[0], this.kerb(-0.6, 0.8))
  }

  protected *acts() {
    const [aunty, driver, student, girl] = this.cast
    yield 4
    while (!this.leaving) {
      for (const me of this.cast) this.look(me, this.animal!)
      yield* this.say(aunty, 'cow-move', 'calm')
      yield 1.5
      yield* this.say(driver, 'cow-no', 'argue')
      this.parts.sound.moo()
      yield 1.5
      if (this.leaving) break
      this.parts.sound.horn('auto')
      yield* this.say(student, 'slang-relax')
      yield* this.say(aunty, 'slang-adjust', 'calm')
      yield 2.5
      if (this.age > COW_STAYS) this.leave()
    }
    for (const me of this.cast) me.person.pose = 'cheer'
    this.parts.sound.cheer(this.loud * 0.5)
    yield* this.say(girl, 'slang-sakkath', 'cheer')
    while (true) {
      for (const me of this.cast) me.person.pose = 'rest'
      yield 5
    }
  }

  get over() {
    return this.leaving
  }
}
