import * as THREE from 'three'
import { clamp, clearShare, type Obstacle } from './collisions.ts'

export type View = { back: number; up: number; lookUp: number }

/** Follows the player from behind. Dragging looks around. */
export class FollowCamera {
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.12, 900)
  /** The direction the camera looks, in the same units as a vehicle's heading. */
  yaw = 0
  private tilt = 0
  private distance = 8
  private height = 3
  private sinceDrag = 10
  private readonly focus = new THREE.Vector3()
  private readonly wanted = new THREE.Vector3()

  drag(dx: number, dy: number) {
    this.yaw -= dx * 0.006
    this.tilt = clamp(this.tilt + dy * 0.004, -0.35, 0.9)
    this.sinceDrag = 0
  }

  /** The arrow keys turn the view on foot. */
  turn(angle: number) {
    this.yaw += angle
  }

  /** Jumps straight behind the player, for example after a teleport. */
  snap(heading: number) {
    this.yaw = heading
    this.tilt = 0
    this.sinceDrag = 10
  }

  /**
   * speedShare is 0 when still and 1 at top speed.
   * turnBehind makes the camera swing back behind the player, which is used for driving.
   */
  update(at: THREE.Vector3, heading: number, view: View, speedShare: number, turnBehind: boolean, walls: Obstacle[], floor: (x: number, z: number, from: number) => number, dt: number) {
    this.sinceDrag += dt
    if (turnBehind && this.sinceDrag > 1.2 && speedShare > 0.03) {
      const difference = Math.atan2(Math.sin(heading - this.yaw), Math.cos(heading - this.yaw))
      this.yaw += difference * (1 - Math.exp(-4.5 * dt))
      this.tilt *= Math.exp(-2 * dt)
    }
    const ease = 1 - Math.exp(-4 * dt)
    this.height += (view.up - this.height) * ease

    // Pull back a little at speed, so fast feels fast.
    const back = view.back * (1 + 0.28 * speedShare)
    this.focus.set(at.x, at.y + view.lookUp, at.z)
    const flat = Math.cos(this.tilt) * back
    this.wanted.set(
      at.x + Math.sin(this.yaw) * flat,
      Math.max(at.y + 0.5, at.y + this.height + Math.sin(this.tilt) * back),
      at.z + Math.cos(this.yaw) * flat,
    )
    // A wall in the way? Move in at once, then ease back out when it is clear.
    const full = this.wanted.distanceTo(this.focus)
    const allowed = full * clearShare(this.focus, this.wanted, walls, 0.25)
    if (allowed < this.distance) this.distance = allowed
    else this.distance += (allowed - this.distance) * ease
    this.camera.position.copy(this.focus).lerp(this.wanted, Math.min(1, this.distance / full))
    // Never below the steps or the ground it stands over.
    const { position } = this.camera
    position.y = Math.max(position.y, floor(position.x, position.z, position.y) + 0.3)
    this.camera.lookAt(this.focus.x - Math.sin(this.yaw) * 3, this.focus.y, this.focus.z - Math.cos(this.yaw) * 3)
  }
}
