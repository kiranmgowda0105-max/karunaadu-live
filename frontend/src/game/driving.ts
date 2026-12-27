// The one driving code that every vehicle uses. It has no graphics, so it can be tested alone.
// Units: metres, seconds and tonnes. Heading 0 faces north (-z), and turning left makes it grow.

export type VehicleSpec = {
  /** Fastest speed in metres per second. */
  topSpeed: number
  /** Engine strength. The same push moves a heavy vehicle more slowly. */
  enginePush: number
  brakePush: number
  weight: number
  /** Radius of the tightest circle it can drive, in metres. */
  turnRadius: number
  /** Half of its width, used for bumping into things. */
  halfWidth: number
  /** Points along its length that can bump into things, from front (+) to back (-). */
  bumpers: number[]
}

export const VEHICLES = {
  auto: { topSpeed: 15, enginePush: 3.2, brakePush: 7, weight: 0.6, turnRadius: 5, halfWidth: 0.8, bumpers: [0.8, -0.7] },
  scooter: { topSpeed: 19, enginePush: 1.5, brakePush: 2.6, weight: 0.2, turnRadius: 4, halfWidth: 0.45, bumpers: [0.6, -0.5] },
  bus: { topSpeed: 13, enginePush: 24, brakePush: 60, weight: 10, turnRadius: 11, halfWidth: 1.35, bumpers: [4, 1.3, -1.3, -4] },
} satisfies Record<string, VehicleSpec>

export type VehicleKind = keyof typeof VEHICLES

export type Car = { x: number; z: number; heading: number; speed: number; steer: number }

/** throttle: 1 forward, -1 brake or reverse. steer: 1 left, -1 right. */
export type DriveInput = { throttle: number; steer: number; handbrake: boolean }

/** Things to bump into: boxes (buildings) and circles (trees, lamps). */
export type Obstacle =
  | { kind: 'box'; minX: number; maxX: number; minZ: number; maxZ: number }
  | { kind: 'circle'; x: number; z: number; r: number }

const REVERSE_SPEED = 4
const ROLLING_DRAG = 0.8

/** Moves the vehicle forward by dt seconds. */
export function drive(car: Car, input: DriveInput, spec: VehicleSpec, obstacles: Obstacle[], dt: number) {
  // Same push, more weight: slower to speed up. This is force = mass x acceleration.
  const acceleration = spec.enginePush / spec.weight
  const braking = spec.brakePush / spec.weight

  if (input.handbrake) {
    car.speed = towardsZero(car.speed, braking * 1.3 * dt)
  } else if (input.throttle > 0) {
    if (car.speed < 0) car.speed = towardsZero(car.speed, braking * dt)
    // The engine helps less and less near top speed.
    else car.speed += acceleration * (1 - car.speed / spec.topSpeed) * dt
  } else if (input.throttle < 0) {
    if (car.speed > 0) car.speed = towardsZero(car.speed, braking * dt)
    else car.speed = Math.max(-REVERSE_SPEED, car.speed - acceleration * 0.6 * dt)
  } else {
    car.speed = towardsZero(car.speed, ROLLING_DRAG * dt)
  }

  // The wheel turns gradually, and more slowly in a heavy vehicle.
  const wheelQuickness = 9 / (1 + Math.sqrt(spec.weight))
  car.steer += (input.steer - car.steer) * Math.min(1, wheelQuickness * dt)

  // Going faster makes the circle wider, so nobody spins at top speed.
  const radius = spec.turnRadius * (1 + (Math.abs(car.speed) / spec.topSpeed) * 2.5)
  car.heading += (car.speed / radius) * car.steer * dt

  car.x -= Math.sin(car.heading) * car.speed * dt
  car.z -= Math.cos(car.heading) * car.speed * dt
  bump(car, spec, obstacles)
}

/** Pushes the vehicle out of anything it touches. Hitting head-on stops it; brushing past only slows it. */
function bump(car: Car, spec: VehicleSpec, obstacles: Obstacle[]) {
  const forwardX = -Math.sin(car.heading)
  const forwardZ = -Math.cos(car.heading)
  for (const along of spec.bumpers) {
    for (const obstacle of obstacles) {
      const push = overlap(car.x + forwardX * along, car.z + forwardZ * along, spec.halfWidth, obstacle)
      if (!push) continue
      car.x += push.x * push.depth
      car.z += push.z * push.depth
      const facing = push.x * forwardX + push.z * forwardZ
      if (facing * car.speed >= 0) continue // Already driving away from it.
      // 1 means straight into the wall, 0 means sliding along it.
      const headOn = Math.abs(facing)
      car.speed *= 1 - headOn * headOn
      // The wall turns the nose away, so scraping past doesn't feel sticky.
      const pushedLeft = push.x * forwardZ - push.z * forwardX
      if (along > 0) car.heading += pushedLeft * (1 - headOn) * 0.05
    }
  }
}

/** How far, and in which direction, a circle must move to stop touching an obstacle. */
function overlap(x: number, z: number, r: number, o: Obstacle) {
  const nearestX = o.kind === 'box' ? clamp(x, o.minX, o.maxX) : o.x
  const nearestZ = o.kind === 'box' ? clamp(z, o.minZ, o.maxZ) : o.z
  const reach = o.kind === 'box' ? r : r + o.r
  const dx = x - nearestX
  const dz = z - nearestZ
  const distance = Math.hypot(dx, dz)
  if (distance >= reach) return null
  if (distance > 0.0001) return { x: dx / distance, z: dz / distance, depth: reach - distance }
  if (o.kind === 'circle') return { x: 1, z: 0, depth: reach }

  // The centre is inside the box, so leave through the closest side.
  const sides = [
    { x: -1, z: 0, depth: x - o.minX + r },
    { x: 1, z: 0, depth: o.maxX - x + r },
    { x: 0, z: -1, depth: z - o.minZ + r },
    { x: 0, z: 1, depth: o.maxZ - z + r },
  ]
  return sides.reduce((best, side) => (side.depth < best.depth ? side : best))
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function towardsZero(value: number, amount: number) {
  return Math.abs(value) <= amount ? 0 : value - Math.sign(value) * amount
}
