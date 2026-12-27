import assert from 'node:assert/strict'
import { test } from 'node:test'
import { drive, VEHICLES, type Car, type DriveInput, type Obstacle, type VehicleKind } from '../src/game/driving.ts'

const KINDS = Object.keys(VEHICLES) as VehicleKind[]
const go: DriveInput = { throttle: 1, steer: 0, handbrake: false }

function run(kind: VehicleKind, input: DriveInput, seconds: number, start: Partial<Car> = {}, obstacles: Obstacle[] = []) {
  const car: Car = { x: 0, z: 0, heading: 0, speed: 0, steer: 0, ...start }
  for (let i = 0; i < seconds * 60; i++) drive(car, input, VEHICLES[kind], obstacles, 1 / 60)
  return car
}

test('every vehicle gets close to its top speed but never past it', () => {
  for (const kind of KINDS) {
    const car = run(kind, go, 40)
    assert.ok(car.speed <= VEHICLES[kind].topSpeed && car.speed > VEHICLES[kind].topSpeed * 0.95, `${kind}: ${car.speed}`)
    assert.ok(car.z < 0 && Math.abs(car.x) < 0.001, 'heading 0 drives north')
  }
})

test('the scooter is quickest off the line and the heavy bus is slowest', () => {
  const [auto, scooter, bus] = KINDS.map((kind) => run(kind, go, 2).speed)
  assert.ok(scooter > auto && auto > bus, `${scooter} > ${auto} > ${bus}`)
})

test('the bus needs a wider turn than the auto, and left turns go left', () => {
  const turn = (kind: VehicleKind) => run(kind, { ...go, steer: 1 }, 3, { speed: 5 }).heading
  assert.ok(turn('auto') > turn('bus') && turn('bus') > 0)
})

test('a parked vehicle does not turn on the spot', () => {
  assert.equal(run('auto', { throttle: 0, steer: 1, handbrake: false }, 2).heading, 0)
})

test('the brake stops first, then reverses slowly', () => {
  const back = run('auto', { ...go, throttle: -1 }, 5, { speed: 10 })
  assert.ok(back.speed < 0 && back.speed >= -4)
  assert.equal(run('bus', { throttle: 1, steer: 0, handbrake: true }, 4, { speed: 12 }).speed, 0)
})

test('nothing drives through a wall, even at top speed', () => {
  const wall: Obstacle = { kind: 'box', minX: -20, maxX: 20, minZ: -40, maxZ: -30 }
  for (const kind of KINDS) {
    const front = Math.max(...VEHICLES[kind].bumpers)
    const car = run(kind, go, 12, { speed: VEHICLES[kind].topSpeed }, [wall])
    assert.ok(car.z - front - VEHICLES[kind].halfWidth >= -30.01, `${kind} stopped at ${car.z}`)
    assert.ok(car.speed < 1)
  }
})

test('brushing along a wall lets you keep going', () => {
  const wall: Obstacle = { kind: 'box', minX: -10, maxX: -2, minZ: -200, maxZ: 10 }
  const car = run('auto', go, 5, { x: -1.2, heading: 0.1, speed: 8 }, [wall])
  assert.ok(car.speed > 5 && car.z < -20, `speed ${car.speed}, z ${car.z}`)
})
