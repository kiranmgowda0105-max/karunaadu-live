// The one driving code that every vehicle uses. It has no graphics, so it can be tested alone.
// Units: metres, seconds and tonnes. Heading 0 faces north (-z), and turning left makes it grow.

import { inTheWay, overlap, settle, type Body, type Ground, type Obstacle } from './collisions.ts'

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
  /** How tall it is, so it passes below bridges but not below a low roof. */
  height: number
  /** Points along its length that can bump into things, from front (+) to back (-). */
  bumpers: number[]
  /** Where the front and back wheels stand along its length. Minus is to the front, as in the 3D models. */
  axles: { front: number; back: number }
}

export const VEHICLES = {
  auto: { topSpeed: 13.9, enginePush: 3, brakePush: 7, weight: 0.6, turnRadius: 5, halfWidth: 0.8, height: 1.9, bumpers: [0.8, -0.7], axles: { front: -1.12, back: 0.88 } },
  scooter: { topSpeed: 19.4, enginePush: 1.35, brakePush: 2.6, weight: 0.2, turnRadius: 4, halfWidth: 0.45, height: 1.7, bumpers: [0.6, -0.5], axles: { front: -0.64, back: 0.56 } },
  bike: { topSpeed: 25, enginePush: 1.9, brakePush: 3, weight: 0.24, turnRadius: 4.6, halfWidth: 0.42, height: 1.7, bumpers: [0.65, -0.55], axles: { front: -0.7, back: 0.62 } },
  cycle: { topSpeed: 6.4, enginePush: 0.17, brakePush: 0.45, weight: 0.09, turnRadius: 3, halfWidth: 0.32, height: 1.75, bumpers: [0.55, -0.5], axles: { front: -0.55, back: 0.53 } },
  car: { topSpeed: 22, enginePush: 4.2, brakePush: 9.5, weight: 1, turnRadius: 5.4, halfWidth: 0.84, height: 1.5, bumpers: [1.05, 0, -1], axles: { front: -1.12, back: 1.14 } },
  van: { topSpeed: 17, enginePush: 4.6, brakePush: 11, weight: 1.7, turnRadius: 6.2, halfWidth: 0.86, height: 1.95, bumpers: [1.25, 0, -1.2], axles: { front: -1.34, back: 1.22 } },
  bus: { topSpeed: 15.3, enginePush: 26, brakePush: 60, weight: 10, turnRadius: 7.5, halfWidth: 1.35, height: 3.1, bumpers: [3.6, 1.8, 0, -1.8, -3.6], axles: { front: -2.9, back: 2.7 } },
} satisfies Record<string, VehicleSpec>

export type VehicleKind = keyof typeof VEHICLES

/** pedal is how far the accelerator is pressed right now, from 0 to 1. */
export type Car = { x: number; y: number; z: number; /** How fast it is falling. */ fall: number; heading: number; speed: number; steer: number; pedal: number }

/** throttle: 1 forward, -1 brake or reverse. steer: 1 left, -1 right. */
export type DriveInput = { throttle: number; steer: number; handbrake: boolean }

/** Wheels roll over kerbs, but not up a flight of steps. */
export const WHEEL_CLIMB = 0.16
export const bodyOf = ({ height }: VehicleSpec): Body => ({ climb: WHEEL_CLIMB, tall: height, feet: 0.3 })

const REVERSE_SPEED = 4
const ROLLING_DRAG = 0.8
/** The strongest sideways pull that the tyres can hold, in metres per second squared. */
const GRIP = 14

/** The circle that the vehicle drives with the steering all the way to one side. */
export function turnRadiusAt(speed: number, spec: VehicleSpec) {
  // Going faster makes the circle wider, so nobody spins at top speed. The pull to the side is speed x speed / radius.
  return Math.max(spec.turnRadius * (1 + (Math.abs(speed) / spec.topSpeed) * 2.5), (speed * speed) / GRIP)
}

/** How far the front wheels point to the side, in radians, to drive that circle. */
export const wheelAngle = (steer: number, speed: number, spec: VehicleSpec) => steer * Math.atan((spec.axles.back - spec.axles.front) / turnRadiusAt(speed, spec))

/** Moves the vehicle forward by dt seconds. Returns how deep it is still stuck in something. */
export function drive(car: Car, input: DriveInput, spec: VehicleSpec, obstacles: Obstacle[], dt: number, ground?: Ground) {
  // Same push, more weight: slower to speed up. This is force = mass x acceleration.
  const acceleration = spec.enginePush / spec.weight
  const braking = spec.brakePush / spec.weight

  // The pedal goes down gradually, so the vehicle never jerks forward.
  const wanted = input.handbrake ? 0 : Math.abs(input.throttle)
  car.pedal += (wanted - car.pedal) * Math.min(1, 5 * dt)

  if (input.handbrake) {
    car.speed = towardsZero(car.speed, braking * 1.3 * dt)
  } else if (input.throttle > 0) {
    if (car.speed < 0) car.speed = towardsZero(car.speed, braking * dt)
    // The engine helps less and less near top speed.
    else car.speed += acceleration * car.pedal * (1 - car.speed / spec.topSpeed) * dt
  } else if (input.throttle < 0) {
    if (car.speed > 0) car.speed = towardsZero(car.speed, braking * dt)
    else car.speed = Math.max(-REVERSE_SPEED, car.speed - acceleration * 0.6 * dt)
  } else {
    car.speed = towardsZero(car.speed, ROLLING_DRAG * dt)
  }

  if (Math.abs(car.speed) < 0.001 && input.throttle === 0) car.speed = 0

  // The wheel turns gradually, and more slowly in a heavy vehicle.
  const wheelQuickness = 9 / (1 + Math.sqrt(spec.weight))
  car.steer += (input.steer - car.steer) * Math.min(1, wheelQuickness * dt)

  // No speed means no turning: the heading changes only as the wheels roll.
  const before = { x: car.x, z: car.z, heading: car.heading }
  const { back } = spec.axles
  const [rearX, rearZ] = [car.x + Math.sin(car.heading) * back, car.z + Math.cos(car.heading) * back]
  car.heading += (car.speed / turnRadiusAt(car.speed, spec)) * car.steer * dt
  // Only the front wheels steer, so the back axle follows and the nose swings around it.
  car.x = rearX - Math.sin(car.heading) * back
  car.z = rearZ - Math.cos(car.heading) * back
  car.x -= Math.sin(car.heading) * car.speed * dt
  car.z -= Math.cos(car.heading) * car.speed * dt
  const body = bodyOf(spec)
  const solids = obstacles.filter((o) => inTheWay(o, car.y, body))
  let inside = bump(car, spec, solids)
  // The gap is too narrow, for example between a bench and a tree: stay where there was room.
  if (inside > 0.02) {
    const was = deepest({ ...car, ...before }, spec, solids)
    if (was < inside) {
      Object.assign(car, before, { speed: 0 })
      inside = was
    }
  }
  settle(car, body, obstacles, ground, dt)
  return inside
}

/** Pushes the vehicle out of anything it touches. Hitting head-on stops it; brushing past only slows it. */
function bump(car: Car, spec: VehicleSpec, obstacles: Obstacle[]) {
  // Up to four rounds, because leaving one wall can push you into another in a corner.
  for (let round = 0; round < 4; round++) {
    let touched = false
    for (const along of spec.bumpers) {
      const forwardX = -Math.sin(car.heading)
      const forwardZ = -Math.cos(car.heading)
      for (const obstacle of obstacles) {
        const push = overlap(car.x + forwardX * along, car.z + forwardZ * along, spec.halfWidth, obstacle)
        if (!push) continue
        touched = true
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
    if (!touched) return 0
  }
  return deepest(car, spec, obstacles)
}

/** How far the vehicle is inside of something. */
function deepest(car: Car, spec: VehicleSpec, obstacles: Obstacle[]) {
  let deep = 0
  for (const along of spec.bumpers) for (const o of obstacles) {
    deep = Math.max(deep, overlap(car.x - Math.sin(car.heading) * along, car.z - Math.cos(car.heading) * along, spec.halfWidth, o)?.depth ?? 0)
  }
  return deep
}

function towardsZero(value: number, amount: number) {
  return Math.abs(value) <= amount ? 0 : value - Math.sign(value) * amount
}
