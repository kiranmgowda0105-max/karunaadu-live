import { overlap, type Obstacle } from './collisions.ts'

// Walking, without any graphics, so it can be tested alone.

export type Walker = { x: number; z: number; heading: number; speed: number }
/** forward and right are from -1 to 1, as seen by the camera. */
export type WalkInput = { forward: number; right: number; run: boolean }

export const WALK_SPEED = 2.4
export const RUN_SPEED = 6
export const BODY_RADIUS = 0.32

/** Moves the person by dt seconds. cameraYaw decides which way "forward" is. */
export function walk(walker: Walker, input: WalkInput, cameraYaw: number, obstacles: Obstacle[], dt: number) {
  // Never faster diagonally: the direction is at most 1 long.
  const push = Math.min(1, Math.hypot(input.forward, input.right))
  const wanted = push * (input.run ? RUN_SPEED : WALK_SPEED)
  walker.speed += (wanted - walker.speed) * Math.min(1, 9 * dt)
  if (push === 0 && walker.speed < 0.05) walker.speed = 0

  if (push > 0.05) {
    // Turn towards where the player wants to go, the short way around.
    const target = cameraYaw - Math.atan2(input.right, input.forward)
    const difference = Math.atan2(Math.sin(target - walker.heading), Math.cos(target - walker.heading))
    walker.heading += difference * Math.min(1, 12 * dt)
  }
  walker.x -= Math.sin(walker.heading) * walker.speed * dt
  walker.z -= Math.cos(walker.heading) * walker.speed * dt

  // Step out of anything solid. Only the part going into the wall is removed, so you slide along it.
  for (let round = 0; round < 2; round++) {
    for (const obstacle of obstacles) {
      const out = overlap(walker.x, walker.z, BODY_RADIUS, obstacle)
      if (!out) continue
      walker.x += out.x * out.depth
      walker.z += out.z * out.depth
    }
  }
}
