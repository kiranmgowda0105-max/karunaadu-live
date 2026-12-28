import * as THREE from 'three'
import { overlap, type Obstacle, type ObstacleGrid } from '../../collisions.ts'
import type { Garage } from '../../garage.ts'
import type { Animals } from '../../people/animals.ts'
import type { Crowd, Member } from '../../people/crowd.ts'
import { PEOPLE, SHOPKEEPERS } from '../../people/looks.ts'
import type { Person, Pose } from '../../person.ts'
import type { Thing } from '../../route.ts'
import type { Sound } from '../../sound.ts'
import type { Hangout } from '../../street/dressRoads.ts'
import { nearestRoad } from '../../world/network.ts'
import { groundHeight, KERB } from '../../world/plan.ts'
import type { StreetVoices } from '../streetVoices.ts'

export type SceneKind = 'cricket' | 'wedding' | 'fight' | 'tea' | 'cow' | 'rally'
export type Player = { x: number; z: number; heading: number; person?: Person }
export type Spot = { x: number; z: number; heading: number }
/** The parts of the game that a scene may use. */
export type Parts = { crowd: Crowd; voices: StreetVoices; sound: Sound; animals: Animals; garage: Garage; solid: ObstacleGrid; hangouts: Hangout[]; high: boolean }

const HEARD = 25

/**
 * One small play on the street. Its story is the function acts(), read from top to bottom:
 * every "yield 2" means "wait two seconds". The base class does the rest.
 */
export abstract class Scene {
  abstract readonly kind: SceneKind
  /** The one phrase to learn here. */
  abstract readonly learn: string
  readonly group = new THREE.Group()
  centre: Spot = { x: 0, z: 0, heading: 0 }
  age = 0
  protected cast: Member[] = []
  protected player: Player = { x: 0, z: 0, heading: 0 }
  protected readonly parts: Parts
  private story: Generator<number> | null = null
  private wait = 0

  constructor(parts: Parts) {
    this.parts = parts
  }

  /** Looks for a place that is between these distances and that suits returns true for. */
  abstract open(player: Player, suits: (at: { x: number; z: number }) => boolean): boolean
  protected abstract acts(): Generator<number>
  /** Things that move in every picture. */
  protected animate(_dt: number) {}

  update(dt: number, player: Player) {
    this.age += dt
    this.player = player
    this.animate(dt)
    this.story ??= this.acts()
    this.wait -= dt
    for (let i = 0; this.wait <= 0 && i < 20; i++) this.wait += this.story.next().value
    this.wait = Math.max(-0.1, this.wait)
  }

  close() {
    for (const me of this.cast) this.parts.crowd.removeActor(me)
    this.cast = []
    this.group.removeFromParent()
    this.group.traverse((part) => part instanceof THREE.Mesh && !part.geometry.userData.shared && part.geometry.dispose())
  }

  /** People and props of the scene are solid too. */
  obstacles(): Obstacle[] {
    return [...this.cast.filter((me) => !me.hidden).map((me) => ({ kind: 'circle' as const, x: me.x, z: me.z, r: 0.27, bottom: me.height, top: me.height + 1.7 })), ...this.props]
  }
  protected props: Obstacle[] = []

  /** What stands or walks on the road. Traffic drives around it. */
  things(): Thing[] {
    return []
  }

  /** 1 next to the scene, 0 from far away. */
  protected get loud() {
    return Math.max(0, 1 - Math.hypot(this.player.x - this.centre.x, this.player.z - this.centre.z) / 70) ** 2
  }

  protected far(at: { x: number; z: number }) {
    return Math.hypot(this.player.x - at.x, this.player.z - at.z)
  }

  /** A place seen from the middle of the scene: metres ahead and metres to the right. turn is where they look, seen from the scene. */
  protected at(ahead: number, right: number, turn = 0): Spot {
    const { x, z, heading } = this.centre
    return { x: x - Math.sin(heading) * ahead + Math.cos(heading) * right, z: z - Math.cos(heading) * ahead - Math.sin(heading) * right, heading: heading + turn }
  }

  protected hire(name: string, spot: Spot, pose: Pose) {
    const character = [...PEOPLE, ...SHOPKEEPERS].find((each) => each.name === name)!
    const me = this.parts.crowd.hire(character, { ...spot, pace: 1.3, pose, onRoad: false })
    this.cast.push(me)
    return me
  }

  protected go(me: Member, spot: Spot, pace = 1.3) {
    if (me.guide) Object.assign(me.guide, spot, { pace })
  }

  protected look(me: Member, at: { x: number; z: number }) {
    if (me.guide) me.guide.heading = Math.atan2(me.x - at.x, me.z - at.z)
  }

  /** Someone speaks, and the story waits until they have finished. */
  protected *say(me: Member, id: string, pose: Pose = 'talk') {
    const before = me.person.pose
    me.person.pose = pose
    const { voices } = this.parts
    if (this.far(me) > HEARD) yield 2
    else {
      voices.say(me, id, this.player)
      yield 0.5
      while (voices.now?.who === me) yield 0.2
    }
    if (me.person.pose === pose) me.person.pose = before
    yield 0.25
  }

  protected blocked(x: number, z: number, r = 0.4) {
    return this.parts.solid.near(x, z).some((o) => overlap(x, z, r, o) !== null)
  }

  /** Free, flat ground beside the roads, for a scene of this size. The front of the scene looks at the player. */
  protected findGround(player: Player, half: { ahead: number; right: number; behind?: number }, suits: (at: { x: number; z: number }) => boolean, facing: (angle: number) => number) {
    for (let tries = 0; tries < 70; tries++) {
      const angle = Math.random() * Math.PI * 2
      const far = 24 + Math.random() * 60
      const [x, z] = [player.x + Math.cos(angle) * far, player.z + Math.sin(angle) * far]
      if (!suits({ x, z }) || groundHeight(x, z) < KERB || this.blocked(x, z, 0.8)) continue
      this.centre = { x, z, heading: facing(Math.atan2(x - player.x, z - player.z)) }
      if (this.isOpen(half)) return true
    }
    return false
  }

  private isOpen(half: { ahead: number; right: number; behind?: number }) {
    const floor = groundHeight(this.centre.x, this.centre.z)
    for (let ahead = -(half.behind ?? half.ahead); ahead <= half.ahead; ahead += 1.4) {
      for (let right = -half.right; right <= half.right; right += 1.4) {
        const { x, z } = this.at(ahead, right)
        const road = nearestRoad(x, z)
        if ((road && road.gap < 0.8) || Math.abs(groundHeight(x, z) - floor) > 0.06 || this.blocked(x, z, 0.75)) return false
      }
    }
    return true
  }
}
