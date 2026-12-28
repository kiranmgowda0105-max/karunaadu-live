import * as THREE from 'three'
import { ModelBuilder } from '../../modelBuilder.ts'
import { PATCHES } from '../../world/patches.ts'
import { groundHeight } from '../../world/plan.ts'
import { Scene, type Player } from './scene.ts'

/** The party stays away from every place of worship on our map. */
const KEEP_AWAY = 130
const WORSHIP = PATCHES.flatMap((patch) => patch.buildings)
  .filter(({ kind }) => ['hindu', 'christian', 'muslim', 'jain', 'sikh', 'buddhist'].includes(kind))
  .map(({ outline }) => outline[0])
/** Drums stay away from places of prayer. */
export const nearWorship = (at: { x: number; z: number }) => WORSHIP.some(([x, z]) => Math.hypot(x - at.x, z - at.z) < KEEP_AWAY)
/** Our own dance tune in five notes. 0 is a rest. Each number counts steps of the scale from a low A. */
const TUNE = [5, 0, 5, 6, 7, 6, 5, 3, 4, 0, 4, 5, 3, 0, 0, 0, 3, 0, 4, 5, 7, 8, 7, 5, 6, 5, 3, 4, 5, 0, 0, 0]
const SCALE = [0, 330, 370, 415, 494, 554, 659, 740, 831]
const BEAT = [1, 0, 2, 1, 0, 2, 1, 2]
const GOLD = 0xf2c14e

/** A wedding under a cloth roof: drums, a pipe, dancing friends, and an aunty who wants everybody to eat. */
export class Wedding extends Scene {
  readonly kind = 'wedding'
  readonly learn = 'wedding-wishes'
  private readonly drums = [makeDrum(), makeDrum()]
  private beat = 0

  open(player: Player, suits: (at: { x: number; z: number }) => boolean) {
    const quiet = (at: { x: number; z: number }) => suits(at) && !nearWorship(at)
    // The open side looks at the player.
    if (!this.findGround(player, { ahead: 11, behind: 4.4, right: 4 }, quiet, (angle) => angle)) return false
    const { high } = this.parts
    this.hire('Savitri', this.at(1.6, -3.2, 0.2), 'wave')
    this.hire('Basavaraj', this.at(-2.4, -0.45), 'rest')
    this.hire('Mangala', this.at(-2.4, 0.45), 'rest')
    this.hire('Shivu', this.at(0.6, 3, 0.9), 'serve')
    this.hire('Kavya', this.at(1.6, -0.8), 'dance')
    this.hire('Rahul', this.at(2, 0.7), 'dance')
    if (high) {
      this.hire('Santhosh', this.at(1.9, 3.2, 0.7), 'serve')
      this.hire('Chetan', this.at(2.9, -0.2), 'dance')
      this.hire('Lakshmi', this.at(-0.6, -3.3, -1.2), 'drink')
    }
    const { x, z, heading } = this.centre
    const tent = makeTent()
    tent.position.set(x, groundHeight(x, z), z)
    tent.rotation.y = heading
    this.group.add(tent, ...(high ? this.drums : [this.drums[0]]))
    for (const [ahead, right] of [[0.4, -3.3], [0.4, 3.3], [-3.4, -3.3], [-3.4, 3.3]]) this.props.push({ kind: 'circle', ...this.at(ahead, right), r: 0.12, bottom: 0, top: 3 })
    for (const right of [-3.1, -2.4, -1.8]) this.props.push({ kind: 'circle', ...this.at(-1.8, right), r: 0.42, bottom: 0, top: 0.9 })
    return true
  }

  protected *acts() {
    const [aunty, groom, bride, , girl, boy] = this.cast
    yield 1
    while (true) {
      this.look(aunty, this.player)
      yield* this.say(aunty, 'wedding-eat', 'wave')
      yield 2.5
      yield* this.say(boy, 'wedding-dance', 'cheer')
      yield 3
      this.look(girl, groom)
      yield* this.say(girl, 'wedding-wishes', 'wave')
      this.parts.sound.cheer(this.loud * 0.6)
      groom.person.pose = bride.person.pose = 'wave'
      yield 1.8
      groom.person.pose = bride.person.pose = 'rest'
      Object.assign(girl.guide!, { heading: this.centre.heading })
      yield 2.5
      this.look(aunty, this.player)
      yield* this.say(aunty, 'wedding-holige', 'wave')
      yield 3
      yield* this.say(boy, 'slang-sakkath', 'cheer')
      yield 4
    }
  }

  protected animate(dt: number) {
    this.drums.forEach((drum, i) => {
      const me = this.cast[i ? 6 : 3]
      if (!me) return
      drum.position.set(me.x - Math.sin(me.heading) * 0.3, me.height + 1, me.z - Math.cos(me.heading) * 0.3)
      drum.rotation.y = me.heading
    })
    // The music. The people dance at the same speed, see MOVES.dance.
    const before = Math.floor(this.beat)
    this.beat += dt * 6.6
    const now = Math.floor(this.beat)
    const { loud } = this
    if (now === before || loud < 0.02) return
    const { sound } = this.parts
    if (BEAT[now % 8]) sound.drum(BEAT[now % 8] === 1, loud * 0.8)
    if (now % 2) return
    const step = TUNE[(now / 2) % TUNE.length]
    if (step) sound.pipe(SCALE[step], 0.34, loud)
  }
}

function makeDrum() {
  const across = { rz: Math.PI / 2 }
  return new ModelBuilder().rod(0, 0, 0, 0.17, 0.5, 0xb5302a, across, 14).rod(0, 0, 0, 0.175, 0.44, 0x8a4a2c, across, 14).rod(0, 0, 0, 0.155, 0.53, 0xf6ead2, across, 14).build()
}

/** Four poles, a striped cloth, strings of marigold, a red wall behind the couple, and a table with food on banana leaves. */
function makeTent() {
  const tent = new ModelBuilder()
  for (const [x, z] of [[-3.3, -0.4], [3.3, -0.4], [-3.3, 3.4], [3.3, 3.4]]) {
    tent.rod(x, 1.5, z, 0.06, 3, GOLD)
    for (let y = 0.3; y < 2.9; y += 0.35) tent.ball(x, y, z, 0.1, y % 0.7 < 0.35 ? 0xf28c28 : 0xf7c948)
  }
  for (let i = 0; i < 8; i++) tent.box(-2.98 + i * 0.85, 3.02, 1.5, 0.85, 0.05, 4.1, i % 2 ? 0xfff1d6 : 0xb5302a)
  for (let i = 0; i <= 30; i++) {
    const x = -3.3 + i * 0.22
    tent.ball(x, 2.85 - Math.abs(Math.sin((i / 30) * Math.PI * 4)) * 0.32, -0.45, 0.075, i % 3 ? 0xf28c28 : 0xf7c948)
  }
  tent.box(0, 1.35, 3.35, 4.4, 2.5, 0.06, 0x9e2430).box(0, 2.55, 3.3, 4.4, 0.12, 0.05, GOLD).box(0, 0.12, 3.3, 4.4, 0.12, 0.05, GOLD)
  tent.add(new THREE.TorusGeometry(0.75, 0.07, 6, 24), 0, 1.7, 3.3, GOLD)
  tent.box(0, 0.02, 2.5, 3, 0.04, 1.5, 0xc23b46)
  tent.box(-2.4, 0.78, 1.8, 1.9, 0.05, 0.75, 0xf6ead2).box(-2.4, 0.4, 1.8, 1.8, 0.75, 0.6, 0xb5302a)
  for (const x of [-3.05, -2.4, -1.75]) {
    tent.box(x, 0.815, 1.8, 0.52, 0.02, 0.3, 0x4f9a3d).ball(x - 0.12, 0.85, 1.8, 0.07, 0xfff8e6).ball(x + 0.05, 0.84, 1.75, 0.05, 0xe0a030).ball(x + 0.15, 0.84, 1.84, 0.045, 0xb5432a)
  }
  return tent.build()
}
