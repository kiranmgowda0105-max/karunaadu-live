import { inTheWay, overlap, PERSON, settle, type Ground, type Obstacle } from './collisions.ts'

// Walking, without any graphics, so it can be tested alone.

/** y is the height of the feet. fall is how fast they are falling, and 0 on the ground. */
export type Walker = { x: number; y: number; z: number; heading: number; speed: number; fall: number }
/** forward and right are from -1 to 1, as seen by the camera. */
export type WalkInput = { forward: number; right: number; run: boolean; /** A fast walk. Running is faster still. */ fast?: boolean }

export const WALK_SPEED = 1.7
export const FAST_SPEED = 2.5
export const RUN_SPEED = 5
export const BODY_RADIUS = 0.32

/** Moves the person by dt seconds. cameraYaw decides which way "forward" is. Returns how deep they are still stuck in something. */
export function walk(walker: Walker, input: WalkInput, cameraYaw: number, obstacles: Obstacle[], dt: number, ground?: Ground) {
  // Never faster diagonally: the direction is at most 1 long.
  const push = Math.min(1, Math.hypot(input.forward, input.right))
  const wanted = push * (input.run ? RUN_SPEED : input.fast ? FAST_SPEED : WALK_SPEED)
  // Nobody is at full speed with the first step, but stopping is quick.
  walker.speed += (wanted - walker.speed) * Math.min(1, (wanted > walker.speed ? 7 : 9) * dt)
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
  // Three rounds, because leaving one wall can push you into another in a corner.
  let inside = 0
  for (let round = 0; round < 3; round++) {
    inside = 0
    for (const obstacle of obstacles) {
      if (!inTheWay(obstacle, walker.y, PERSON)) continue
      const out = overlap(walker.x, walker.z, BODY_RADIUS, obstacle)
      if (!out) continue
      walker.x += out.x * out.depth
      walker.z += out.z * out.depth
      inside = Math.max(inside, out.depth)
    }
    if (!inside) break
  }
  settle(walker, PERSON, obstacles, ground, dt)
  return inside
}
