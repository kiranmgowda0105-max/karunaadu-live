import * as THREE from 'three'
import { Cricket } from './cricket.ts'
import { Rally } from './rally.ts'
import { Cow, Fight, TeaStall } from './roadside.ts'
import type { Parts, Player, Scene, SceneKind } from './scene.ts'
import { Wedding } from './wedding.ts'

const MAKERS: Record<SceneKind, new (parts: Parts) => Scene> = { cricket: Cricket, wedding: Wedding, fight: Fight, tea: TeaStall, cow: Cow, rally: Rally }
export const SCENE_KINDS = Object.keys(MAKERS) as SceneKind[]
/** Two scenes are never closer to each other than this. */
const APART = 38
const FORGET = 125
/** After this long, a scene that nobody watches makes room for another one. */
const LONG_ENOUGH = 140
const NEAR = 17

/** What the page shows about the scene next to the player. */
export type SceneStatus = { kind: SceneKind; learn: string; canBat: boolean; runs: number | null }

/** Puts one or two small plays on the streets around the player, never more. Each player sees their own. */
export class Scenes {
  readonly group = new THREE.Group()
  readonly active: Scene[] = []
  private readonly parts: Parts
  /** The festival is the first thing to see in the city. After it the scenes come in any order. */
  private bag: SceneKind[] = ['rally']
  private wait = 2
  /** Just after arriving, a scene may appear anywhere. Later only out of sight. */
  private fresh = 8
  /** Off while a film shot decides what is played. */
  automatic = true

  constructor(parts: Parts) {
    this.parts = parts
  }

  /** quiet means that the player is busy with a talk or a mission, so nothing new starts. */
  update(dt: number, player: Player, quiet: boolean) {
    this.fresh -= dt
    for (const scene of [...this.active]) {
      const far = distance(scene.centre, player)
      const done = scene instanceof Cow && scene.over
      if (this.automatic && (far > FORGET || (scene.age > LONG_ENOUGH && far > 50) || (done && far > 30))) this.close(scene)
      else scene.update(dt, player)
    }
    this.parts.voices.hush = this.near(player, 30) !== null
    this.wait -= dt
    if (!this.automatic || quiet || this.wait > 0 || this.active.length >= (this.parts.high ? 2 : 1)) return
    this.wait = this.fresh > 0 ? 0.5 : 3
    if (!this.bag.length) this.bag = SCENE_KINDS.filter((kind) => !this.active.some((scene) => scene.kind === kind)).sort(() => Math.random() - 0.5)
    // If it does not fit here, the next one is tried in a moment.
    if (this.start(this.bag.pop()!, player) && this.fresh <= 0) this.wait = 15
  }

  start(kind: SceneKind, player: Player) {
    const scene = new MAKERS[kind](this.parts)
    const suits = (at: { x: number; z: number }) => {
      const far = distance(at, player)
      const behind = (at.x - player.x) * -Math.sin(player.heading) + (at.z - player.z) * -Math.cos(player.heading) < 0
      return far > 18 && far < 90 && (this.fresh > 0 || behind || far > 65) && this.active.every((other) => distance(other.centre, at) > APART)
    }
    if (!scene.open(player, suits)) {
      scene.close()
      return null
    }
    this.active.push(scene)
    this.group.add(scene.group)
    return scene
  }

  /** The player went somewhere else. */
  clear() {
    for (const scene of [...this.active]) this.close(scene)
    this.fresh = 8
    this.wait = 0.4
  }

  private close(scene: Scene) {
    scene.close()
    this.active.splice(this.active.indexOf(scene), 1)
  }

  near(player: Player, reach = NEAR) {
    return this.active.find((scene) => distance(scene.centre, player) < reach) ?? null
  }

  status(player: Player): SceneStatus | null {
    const scene = this.near(player)
    if (!scene) return null
    const game = scene instanceof Cricket ? scene : null
    return { kind: scene.kind, learn: scene.learn, canBat: game?.canBat ?? false, runs: game?.runs ?? null }
  }

  obstaclesNear(x: number, z: number) {
    return this.active.filter((scene) => distance(scene.centre, { x, z }) < 25).flatMap((scene) => scene.obstacles())
  }

  /** For the traffic: what it must drive around. */
  things() {
    return this.active.flatMap((scene) => scene.things())
  }

  honk(x: number, z: number) {
    for (const scene of this.active) if (scene instanceof Cow && distance(scene.centre, { x, z }) < 20) scene.honk()
  }

  // --- Batting

  get cricket() {
    return this.active.find((scene) => scene instanceof Cricket) ?? null
  }

  get batting() {
    return this.cricket !== null && this.cricket.runs !== null
  }
}

const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
