import * as THREE from 'three'
import { ARMS, CHEST, FOREARMS, HEAD, HIPS, makeBody, SHINS, THIGHS } from './people/body.ts'
import { PLAYER_LOOKS, type Look } from './people/looks.ts'
import { RUN_SPEED, WALK_SPEED } from './walking.ts'

/** What the arms do while standing still. */
export type Pose = 'rest' | 'talk' | 'listen' | 'drink' | 'serve' | 'phone' | 'wave'

/** One person: a body, and the maths that makes it breathe, walk, run and gesture. */
export class Person {
  readonly root = new THREE.Group()
  pose: Pose = 'rest'
  private readonly bones: THREE.Bone[]
  private readonly hipHeight: number
  private readonly stepSize: number
  private readonly tall: number
  private stride = Math.random() * 6
  private clock = Math.random() * 60
  private amount = 0

  /** A number is one of the four player looks. */
  constructor(look: number | Look = 0) {
    const chosen = typeof look === 'number' ? PLAYER_LOOKS[look % PLAYER_LOOKS.length].look : look
    const { mesh, bones, long } = makeBody(chosen)
    this.root.add(mesh)
    this.bones = bones
    this.hipHeight = bones[HIPS].position.y
    // Nobody takes huge steps in a saree.
    this.stepSize = long ? 0.62 : 1
    this.tall = chosen.height ?? 1
  }

  draw(x: number, y: number, z: number, heading: number, speed: number, dt: number) {
    const { bones } = this
    this.clock += dt
    this.root.position.set(x, y, z)
    this.root.rotation.y = heading

    // The stride follows the distance covered, so the feet don't slide. 0 = standing, 1 = running.
    const running = Math.min(1, Math.max(0, (speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED)))
    // Slow walkers take small steps. Starting and stopping is gradual.
    this.amount += (Math.min(1, speed / 1.3) - this.amount) * Math.min(1, 10 * dt)
    const moving = this.amount
    const pace = Math.min(1, 0.55 + (speed / WALK_SPEED) * 0.45)
    this.stride += (speed * dt * (3.7 - running * 1.85)) / (this.stepSize * pace * this.tall)
    const swing = moving * (0.44 + running * 0.42) * this.stepSize * pace
    const breath = Math.sin(this.clock * 1.7)
    const still = 1 - moving
    // Standing people shift their weight from one leg to the other.
    const sway = Math.sin(this.clock * 0.55) * still

    for (const side of [0, 1]) {
      const phase = this.stride + side * Math.PI
      const out = side ? 1 : -1
      const forward = Math.sin(phase)
      const lift = Math.max(0, Math.cos(phase))
      bones[THIGHS[side]].rotation.set(forward * swing + lift * running * 0.35, 0, out * (0.02 + still * 0.025) - sway * 0.02)
      // The knee bends while the leg swings forward, and stays nearly straight on the ground.
      bones[SHINS[side]].rotation.x = -(lift ** 1.4) * moving * (0.62 + running * 1.05) * this.stepSize - running * 0.18 - 0.03
      bones[ARMS[side]].rotation.set(-forward * swing * (0.72 + running * 0.35), 0, out * (0.075 + breath * 0.012 * still + running * 0.08))
      bones[FOREARMS[side]].rotation.set(0.16 + moving * 0.16 + running * 1.25, 0, -out * running * 0.25)
    }
    // Hips drop a little at every step and turn against the shoulders.
    const bounce = Math.abs(Math.cos(this.stride))
    bones[HIPS].position.y = this.hipHeight - moving * (0.022 + running * 0.03) + bounce * moving * (0.022 + running * 0.05) - still * 0.004
    bones[HIPS].position.x = sway * 0.018
    bones[HIPS].rotation.set(0, Math.sin(this.stride) * moving * 0.09, sway * 0.022)
    bones[CHEST].rotation.set(-moving * 0.035 - running * 0.17 + breath * 0.008, -Math.sin(this.stride) * moving * (0.14 + running * 0.1), -sway * 0.03)
    bones[HEAD].rotation.set(moving * 0.02 + running * 0.12, Math.sin(this.clock * 0.43) * 0.16 * still, 0)
    if (still > 0.5 && this.pose !== 'rest') this.gesture(still)
  }

  private gesture(still: number) {
    const { bones, clock } = this
    const left = [bones[ARMS[0]].rotation, bones[FOREARMS[0]].rotation]
    const right = [bones[ARMS[1]].rotation, bones[FOREARMS[1]].rotation]
    const blend = (rotation: THREE.Euler, x: number, z: number) => rotation.set(x * still, rotation.y, z * still)
    switch (this.pose) {
      case 'talk': {
        // The hands move while speaking, then rest for a moment.
        const live = Math.max(0, Math.sin(clock * 0.8)) ** 0.5
        blend(right[0], 0.25 + live * 0.35, 0.12 + live * 0.12)
        blend(right[1], 0.5 + live * (0.9 + Math.sin(clock * 5) * 0.28), -0.2 * live)
        blend(left[1], 0.3 + live * (0.5 + Math.sin(clock * 4.2) * 0.2), 0.1)
        bones[HEAD].rotation.x = Math.sin(clock * 3.1) * 0.06
        break
      }
      case 'listen':
        bones[HEAD].rotation.x = Math.max(0, Math.sin(clock * 2.2)) * -0.1
        break
      case 'drink': {
        const sip = Math.max(0, Math.sin(clock * 0.6)) ** 3
        blend(right[0], 0.35 + sip * 0.55, -0.05)
        blend(right[1], 1.35 + sip * 0.75, -0.3)
        bones[HEAD].rotation.x = sip * 0.18
        break
      }
      case 'serve':
        blend(right[0], 0.45 + Math.sin(clock * 1.4) * 0.12, 0.06)
        blend(right[1], 0.95 + Math.sin(clock * 1.9) * 0.18, -0.12)
        blend(left[0], 0.42, -0.06)
        blend(left[1], 0.9, 0.12)
        break
      case 'phone':
        blend(right[0], 0.55, -0.05)
        blend(right[1], 1.55, -0.35)
        bones[HEAD].rotation.x = -0.3
        break
      case 'wave':
        blend(right[0], 0.15, 2.45)
        blend(right[1], 0.2, 0.3 + Math.sin(clock * 9) * 0.4)
        break
    }
  }
}
