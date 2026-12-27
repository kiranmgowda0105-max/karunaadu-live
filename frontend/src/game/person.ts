import * as THREE from 'three'
import { ModelBuilder } from './modelBuilder.ts'
import { RUN_SPEED, WALK_SPEED } from './walking.ts'

const SKIN = 0x8d5a3b
const SHIRTS = [0xe8a33d, 0x3f8f8a, 0xc8553d, 0x6b5ca5]
const JEANS = 0x36476b
const SHOES = 0xece6da

/** The player's body. Legs and arms are separate parts that swing from the hip and shoulder. */
export class Person {
  readonly root = new THREE.Group()
  private readonly upper = new THREE.Group()
  private readonly thighs: THREE.Group[] = []
  private readonly shins: THREE.Group[] = []
  private readonly arms: THREE.Group[] = []
  private readonly forearms: THREE.Group[] = []
  private stride = 0
  private clock = 0

  /** look will choose the clothes. For now it only changes the shirt colour. */
  constructor(look = 0) {
    const SHIRT = SHIRTS[look % SHIRTS.length]
    const torso = new ModelBuilder()
      .rounded(0, 0.3, 0, 0.42, 0.56, 0.24, SHIRT, 0.1)
      .rounded(0, 0.02, 0, 0.36, 0.16, 0.23, JEANS, 0.06)
      .rounded(0, 0.32, 0.17, 0.3, 0.4, 0.15, 0x7a3b4e, 0.06) // A backpack, so you always know which way they face.
      .rod(0, 0.62, 0, 0.06, 0.12, SKIN)
      .ball(0, 0.79, 0, 0.15, SKIN)
      .ball(0, 0.77, -0.15, 0.025, 0x7d4d31)
      .add(new THREE.SphereGeometry(0.165, 14, 8, 0, Math.PI * 2, 0, 1.5), 0, 0.81, 0.012, 0x231b1c, { rx: 0.4 })
    for (const x of [-0.055, 0.055]) torso.ball(x, 0.81, -0.135, 0.018, 0x1b1517)
    this.upper.position.y = 0.88
    this.upper.add(torso.build())
    this.root.add(this.upper)

    for (const x of [-0.11, 0.11]) {
      const thigh = joint(this.root, x, 0.86, 0)
      thigh.add(new ModelBuilder().rounded(0, -0.2, 0, 0.17, 0.46, 0.18, JEANS, 0.07).build())
      const shin = joint(thigh, 0, -0.41, 0)
      shin.add(new ModelBuilder().rounded(0, -0.19, 0, 0.14, 0.42, 0.15, JEANS, 0.06).rounded(0, -0.41, -0.05, 0.14, 0.1, 0.28, SHOES, 0.045).build())
      this.thighs.push(thigh)
      this.shins.push(shin)
    }
    for (const x of [-0.27, 0.27]) {
      const arm = joint(this.upper, x, 0.5, 0)
      arm.add(new ModelBuilder().rounded(0, -0.13, 0, 0.12, 0.32, 0.13, SHIRT, 0.055).build())
      const forearm = joint(arm, 0, -0.27, 0)
      forearm.add(new ModelBuilder().rounded(0, -0.12, 0, 0.09, 0.28, 0.09, SKIN, 0.04).ball(0, -0.28, 0, 0.055, SKIN).build())
      this.arms.push(arm)
      this.forearms.push(forearm)
    }
  }

  draw(x: number, y: number, z: number, heading: number, speed: number, dt: number) {
    this.clock += dt
    this.root.position.set(x, y, z)
    this.root.rotation.y = heading

    // The stride follows the distance covered, so the feet don't slide. 0 = standing, 1 = running.
    const running = Math.max(0, (speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED))
    const moving = Math.min(1, speed / WALK_SPEED)
    this.stride += speed * dt * (3.1 - running * 1.2)
    const swing = moving * (0.5 + running * 0.45)
    const breath = Math.sin(this.clock * 1.9) * (1 - moving)

    for (const side of [0, 1]) {
      const phase = this.stride + side * Math.PI
      this.thighs[side].rotation.x = Math.sin(phase) * swing
      // The knee bends while the leg swings forward, and stays straight on the ground.
      this.shins[side].rotation.x = -Math.max(0, Math.cos(phase)) * moving * (0.7 + running * 0.9) - running * 0.15
      this.arms[side].rotation.x = -Math.sin(phase) * swing * 0.9
      this.arms[side].rotation.z = (side ? 1 : -1) * (0.07 + breath * 0.015)
      this.forearms[side].rotation.x = 0.12 + moving * 0.2 + running * 1.1
    }
    this.root.position.y += Math.abs(Math.cos(this.stride)) * moving * (0.025 + running * 0.05)
    this.upper.position.y = 0.88 + breath * 0.008
    this.upper.rotation.x = -running * 0.16
    this.upper.rotation.y = Math.sin(this.stride) * moving * 0.08
  }
}

function joint(parent: THREE.Object3D, x: number, y: number, z: number) {
  const group = new THREE.Group()
  group.position.set(x, y, z)
  parent.add(group)
  return group
}
