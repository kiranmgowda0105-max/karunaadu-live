import * as THREE from 'three'
import { ModelBuilder } from '../../modelBuilder.ts'
import type { Member } from '../../people/crowd.ts'
import { BOWL_SECONDS, RELEASE } from '../../people/moves.ts'
import type { Person } from '../../person.ts'
import { groundHeight } from '../../world/plan.ts'
import { Scene, type Player } from './scene.ts'

const CREASE = -6
const BOWLING = 4.6
const RUN_UP = 9.2
/** Seconds from the bowler's hand to the bat. */
const FLIGHT = 0.95
/** Press this long before the ball arrives, because the bat needs a moment too. */
const EARLY = 0.14
const UP = new THREE.Vector3(0, 1, 0)

/** What a swing is worth. late is how many seconds after the best moment it came, or null for no swing. */
export function runsFor(late: number | null) {
  const off = late === null ? 1 : Math.abs(late)
  return off < 0.09 ? 6 : off < 0.17 ? 4 : off < 0.27 ? 1 : 0
}

/** Cricket on any free piece of ground: a big hit, then a long argument about out or not out. The player can bat. */
export class Cricket extends Scene {
  readonly kind = 'cricket'
  readonly learn = 'slang-sakkath'
  /** The player's runs, or null while someone else bats. */
  runs: number | null = null
  private readonly bat = new ModelBuilder().box(0, -0.42, 0, 0.11, 0.56, 0.045, 0xe8c98f).box(0, -0.42, -0.03, 0.05, 0.5, 0.03, 0xd9b476).rod(0, -0.02, 0, 0.02, 0.3, 0x2f4a7a).build()
  private readonly ball = new ModelBuilder().ball(0, 0, 0, 0.055, 0xd8f04a).build()
  private readonly wickets = [CREASE - 0.9, BOWLING + 0.3].map((ahead) => ({ ahead, mesh: makeWickets() }))
  private flying: { t: number; path: (t: number) => THREE.Vector3; seconds: number } | null = null
  private clock = 0
  /** When the player pressed. */
  private swungAt: number | null = null
  private wantsBat = false

  open(player: Player, suits: (at: { x: number; z: number }) => boolean) {
    if (!this.findGround(player, { ahead: 9, right: 3.6 }, suits, () => Math.floor(Math.random() * 8) * (Math.PI / 4))) return false
    this.hire('Arjun', this.at(CREASE, 0), 'bat')
    this.hire('Nikhil', this.at(RUN_UP, 0, Math.PI), 'rest')
    this.hire('Joseph', this.at(BOWLING + 1.6, -1.8, Math.PI), 'rest')
    this.hire('Chetan', this.at(1, 3.4, 1.4), 'rest')
    if (this.parts.high) {
      this.hire('Rahul', this.at(-2.5, -3.4, -1.2), 'rest')
      this.hire('Meghana', this.at(3.5, -3.6, -2), 'rest')
      this.hire('Ayesha', this.at(-8, 1.4, 0.2), 'listen')
      this.hire('Santhosh', this.at(5.5, 3.6, 2.2), 'rest')
    } else this.hire('Rahul', this.at(-2.5, -3.2, -1.2), 'rest')
    this.group.add(this.bat, this.ball)
    for (const { ahead, mesh } of this.wickets) {
      const { x, z, heading } = this.at(ahead, 0)
      mesh.position.set(x, groundHeight(x, z), z)
      mesh.rotation.y = heading
      this.group.add(mesh)
      this.props.push({ kind: 'circle', x, z, r: 0.2, bottom: 0, top: 0.9 })
    }
    return true
  }

  // --- The player's turn

  get canBat() {
    return this.runs === null && !this.wantsBat && Math.min(this.far(this.at(0, 0)), this.far(this.at(CREASE, 0))) < 8
  }

  /** Returns where the player stands to bat. */
  startBatting() {
    this.runs = 0
    const [batter] = this.cast
    this.go(batter, this.at(CREASE + 1.5, 3, 1.2), 2.6)
    batter.person.pose = 'rest'
    return this.at(CREASE, 0)
  }

  stopBatting() {
    this.runs = null
    const [batter] = this.cast
    this.go(batter, this.at(CREASE, 0), 2.6)
    batter.person.pose = 'bat'
  }

  swing() {
    if (this.swungAt !== null && this.clock - this.swungAt < 0.6) return
    this.swungAt = this.clock
    this.player.person?.again('hit')
  }

  // --- The story

  protected *acts() {
    const [batter, bowler, umpire, boy, friend] = this.cast
    const others = this.cast.slice(2)
    let ball = 0
    yield 1.5
    while (true) {
      const mine = this.runs !== null
      const person = mine ? this.player.person : batter.person
      person?.again('bat')
      this.swungAt = null
      yield* this.runIn(bowler)
      this.deliver()
      const arrives = this.clock + FLIGHT
      let runs = 0
      if (mine) {
        yield FLIGHT + EARLY
        runs = runsFor(this.swungAt === null || this.swungAt < arrives - 0.6 ? null : this.swungAt - (arrives - EARLY))
      } else {
        runs = [6, 0, 4, 6][ball++ % 4]
        yield FLIGHT - EARLY
        if (runs) person?.again('hit')
        yield EARLY
      }
      const still = mine === (this.runs !== null) // The player may have left in between.
      if (runs) {
        this.hitAway(runs)
        if (mine && still) this.runs! += runs
        yield 0.35
        if (runs >= 4) {
          this.parts.sound.cheer(this.loud)
          for (const me of others) me.person.pose = 'cheer'
          yield* this.say(friend, runs === 6 ? 'cricket-six' : 'slang-sakkath', 'cheer')
          for (const me of others) me.person.pose = 'rest'
        }
        if (runs === 6) yield* this.say(boy, 'cricket-ball', 'confused')
        else yield 1.2
        if (!mine) person!.pose = 'rest'
      } else {
        this.parts.sound.knock(this.loud, true)
        this.knockDown(true)
        this.flying = null
        yield* this.argue(mine ? null : batter, bowler, umpire, friend)
        this.knockDown(false)
      }
      if (this.runs === null && !mine) {
        batter.person.pose = 'bat'
        if (this.far(this.centre) < 16 && ball % 2 === 0) {
          this.look(friend, this.player)
          yield* this.say(friend, 'cricket-bat', 'wave')
        }
      }
      this.go(bowler, this.at(RUN_UP, 0, Math.PI), 2.4)
      yield 2
    }
  }

  /** "Out!" "Not out!" It ends with a shrug, as always. */
  private *argue(batter: Member | null, bowler: Member, umpire: Member, friend: Member) {
    bowler.person.pose = 'cheer'
    yield* this.say(bowler, 'cricket-out', 'cheer')
    umpire.person.pose = 'finger'
    const defender = batter ?? friend
    this.go(bowler, this.at(CREASE + 2.6, 0.5, Math.PI), 3)
    if (batter) this.go(batter, this.at(CREASE + 1.2, 0.3), 1.5)
    else this.go(friend, this.at(CREASE + 1.6, 1.3, -0.3), 3)
    this.parts.sound.cheer(this.loud * 0.4, 2.5)
    yield* this.say(defender, 'cricket-notout', 'argue')
    bowler.person.pose = 'argue'
    yield* this.say(bowler, 'cricket-out', 'argue')
    yield* this.say(umpire, 'slang-relax', 'calm')
    umpire.person.pose = 'rest'
    yield* this.say(bowler, 'fight-ok')
    bowler.person.pose = 'rest'
    if (batter) this.go(batter, this.at(CREASE, 0))
    else this.go(friend, this.at(-2.5, -3.3, -1.2), 2.5)
  }

  private *runIn(bowler: Member) {
    this.go(bowler, this.at(BOWLING, 0, Math.PI), 4.6)
    yield (RUN_UP - BOWLING) / 4.6
    bowler.person.again('bowl')
    yield RELEASE
    setTimeout(() => bowler.person.pose === 'bowl' && (bowler.person.pose = 'rest'), (BOWL_SECONDS - RELEASE) * 1000 + 250)
  }

  // --- The ball

  /** From the hand, one bounce, to the bat. */
  private deliver() {
    const [from, bounce, to] = [this.point(BOWLING - 0.5, 0.2, 2.05), this.point(-2.6, 0.1, 0.05), this.point(CREASE + 0.1, 0.15, 0.55)]
    const turn = 0.7
    this.flying = {
      t: 0, seconds: FLIGHT + 0.16,
      path: (t) => {
        const share = t / FLIGHT
        if (share < turn) {
          const s = share / turn
          return from.clone().lerp(bounce, s).setY(THREE.MathUtils.lerp(from.y, bounce.y, s * s))
        }
        const s = (share - turn) / (1 - turn)
        return bounce.clone().lerp(to, s).setY(bounce.y + (to.y - bounce.y) * Math.sin((Math.min(1.3, s) * Math.PI) / 2))
      },
    }
  }

  private hitAway(runs: number) {
    this.parts.sound.knock(this.loud)
    const start = this.point(CREASE + 0.3, 0.1, 0.8)
    const side = (Math.random() - 0.5) * (runs === 6 ? 0.7 : 1.4)
    const [speed, up] = runs === 6 ? [15, 13.5] : runs === 4 ? [15, 3.4] : [7, 1.5]
    const away = this.point(CREASE + Math.cos(side) * 10, Math.sin(side) * 10, 0.8).sub(start).setY(0).normalize()
    const floor = start.y - 0.75
    this.flying = {
      t: 0, seconds: runs === 6 ? 3 : 2.2,
      path: (t) => {
        const at = start.clone().addScaledVector(away, speed * t * (runs === 6 ? 1 : 1 - t * 0.2))
        at.y = start.y + up * t - 4.9 * t * t
        // Low balls hop along the ground.
        if (at.y < floor) at.y = floor + Math.abs(Math.sin(t * 6)) * 0.25 * Math.max(0, 1 - t / 2)
        return at
      },
    }
  }

  private point(ahead: number, right: number, up: number) {
    const { x, z } = this.at(ahead, right)
    return new THREE.Vector3(x, groundHeight(x, z) + up, z)
  }

  private knockDown(down: boolean) {
    this.wickets[0].mesh.rotation.x = down ? 0.75 : 0
  }

  protected animate(dt: number) {
    this.clock += dt
    const { flying } = this
    this.ball.visible = flying !== null
    if (flying) {
      flying.t += dt
      if (flying.t > flying.seconds) this.flying = null
      else this.ball.position.copy(flying.path(flying.t))
    }
    const holder: Person | undefined = this.runs === null ? this.cast[0].person : this.player.person
    const tool = holder?.tool
    this.bat.visible = Boolean(tool && holder!.root.visible)
    if (!tool) return
    this.bat.position.copy(tool.at)
    this.bat.quaternion.setFromUnitVectors(UP, tool.to.clone().negate())
  }
}

function makeWickets() {
  const wood = 0xcfa66a
  const builder = new ModelBuilder()
  for (const x of [-0.11, 0, 0.11]) builder.rod(x, 0.36, 0, 0.018, 0.72, wood)
  return builder.box(0, 0.05, 0.12, 0.42, 0.1, 0.18, 0xa8553c).box(0, 0.73, 0, 0.26, 0.02, 0.03, wood).build()
}
