import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boxAt, clearShare, ObstacleGrid, type Obstacle } from '../src/game/collisions.ts'
import { drive, turnRadiusAt, VEHICLES, wheelAngle, type Car, type DriveInput, type VehicleKind } from '../src/game/driving.ts'

const KINDS = Object.keys(VEHICLES) as VehicleKind[]
const go: DriveInput = { throttle: 1, steer: 0, handbrake: false }

function run(kind: VehicleKind, input: DriveInput, seconds: number, start: Partial<Car> = {}, obstacles: Obstacle[] = []) {
  const car: Car = { x: 0, y: 0, z: 0, fall: 0, heading: 0, speed: 0, steer: 0, pedal: 0, ...start }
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
  const [auto, scooter, bus] = (['auto', 'scooter', 'bus'] as const).map((kind) => run(kind, go, 2).speed)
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
  const wall: Obstacle = boxAt(0, -35, 40, 10)
  for (const kind of KINDS) {
    const front = Math.max(...VEHICLES[kind].bumpers)
    const car = run(kind, go, 12, { speed: VEHICLES[kind].topSpeed }, [wall])
    assert.ok(car.z - front - VEHICLES[kind].halfWidth >= -30.01, `${kind} stopped at ${car.z}`)
    assert.ok(car.speed < 1)
  }
})

test('brushing along a wall lets you keep going', () => {
  const wall: Obstacle = boxAt(-6, -95, 8, 210)
  const car = run('auto', go, 5, { x: -1.2, heading: 0.1, speed: 8 }, [wall])
  assert.ok(car.speed > 5 && car.z < -20, `speed ${car.speed}, z ${car.z}`)
})

test('coasting slows down gently without going backwards', () => {
  const car = run('auto', { throttle: 0, steer: 0, handbrake: false }, 3, { speed: 10 })
  assert.ok(car.speed > 6 && car.speed < 9, `${car.speed}`)
  assert.equal(run('auto', { throttle: 0, steer: 0, handbrake: false }, 30, { speed: 10 }).speed, 0)
})

test('steering is gentler at high speed', () => {
  const turned = (speed: number) => {
    const car = run('scooter', { ...go, steer: 1 }, 1, { speed, steer: 1 })
    return car.heading / car.speed
  }
  assert.ok(turned(5) > turned(18) * 1.3)
})

test('a vehicle driven into a corner stays outside and can reverse out', () => {
  const corner: Obstacle[] = [
    boxAt(0, -25, 60, 10),
    boxAt(10, 0, 10, 60),
  ]
  for (const kind of KINDS) {
    const car = run(kind, go, 8, { heading: -0.7 }, corner)
    assert.ok(car.x < 5 && car.z > -20, `${kind} got through`)
    const before = { ...car }
    for (let i = 0; i < 240; i++) drive(car, { ...go, throttle: -1 }, VEHICLES[kind], corner, 1 / 60)
    assert.ok(Math.hypot(car.x - before.x, car.z - before.z) > 2, `${kind} is stuck`)
  }
})

test('the grid finds nearby obstacles and skips far ones', () => {
  const tree: Obstacle = { kind: 'circle', x: 100, z: 100, r: 1 }
  const grid = new ObstacleGrid([tree])
  assert.deepEqual(grid.near(104, 97), [tree])
  assert.deepEqual(grid.around(112, 95), [tree], 'the camera looks further')
  assert.deepEqual(grid.near(-100, 100), [])
})

test('the camera view stops at a wall but passes over a low one', () => {
  const wall = (height: number): Obstacle => boxAt(0, 5, 10, 2, 0, 0, height)
  const see = (height: number) => clearShare({ x: 0, y: 1, z: 0 }, { x: 0, y: 5, z: 10 }, [wall(height)], 0)
  assert.equal(see(20), 0.4)
  assert.equal(see(1), 1)
})

test('vehicles roll over a kerb but not up a flight of steps', () => {
  const kerb = boxAt(0, -20, 20, 20, 0, 0, 0.12)
  const steps = [1, 2, 3].map((i) => boxAt(0, -30 - i, 20, 20, 0, 0, i * 0.17))
  for (const kind of KINDS) {
    const over = run(kind, go, 4, { speed: 5 }, [kerb])
    assert.ok(over.z < -10 && over.y <= 0.12, `${kind} at ${over.z}`)
    assert.ok(run(kind, go, 10, { speed: 5 }, steps).z > -21, `${kind} climbed the steps`)
  }
})

test('a scooter never ends up inside a bench or a tree when the gap is too narrow', () => {
  const things = [boxAt(-0.55, -6, 1, 1.8, 0.2), boxAt(0.9, -6.2, 1, 1.8, -0.3)]
  for (let i = 0; i < 9; i++) {
    const car = { x: -0.4 + i * 0.1, y: 0, z: 0, fall: 0, heading: (i - 4) * 0.03, speed: 12, steer: 0, pedal: 1 }
    for (let n = 0; n < 200; n++) assert.ok(drive(car, { throttle: 1, steer: 0, handbrake: false }, VEHICLES.scooter, things, 1 / 60) < 0.05)
  }
})

test('driving tells when the vehicle is inside something, so it can be rescued', () => {
  const car = { x: 0, y: 0, z: 0, fall: 0, heading: 0, speed: 0, steer: 0, pedal: 0 }
  assert.ok(drive(car, { throttle: 0, steer: 0, handbrake: false }, VEHICLES.bus, [boxAt(-1.2, 0, 1, 20), boxAt(1.2, 0, 1, 20)], 1 / 60) > 0.3)
})

test('the back wheels never slide sideways, because only the front wheels steer', () => {
  for (const kind of KINDS) {
    const { back } = VEHICLES[kind].axles
    const car: Car = { x: 0, y: 0, z: 0, fall: 0, heading: 0.4, speed: 5, steer: 1, pedal: 0 }
    for (let i = 0; i < 60; i++) {
      const rear = (c: Car) => [c.x + Math.sin(c.heading) * back, c.z + Math.cos(c.heading) * back]
      const [x, z] = rear(car)
      drive(car, { ...go, steer: 1 }, VEHICLES[kind], [], 1 / 60)
      const [dx, dz] = [rear(car)[0] - x, rear(car)[1] - z]
      const sideways = dx * Math.cos(car.heading) - dz * Math.sin(car.heading)
      assert.ok(Math.abs(sideways) < 1e-6, `${kind} slides ${sideways}`)
    }
  }
})

test('no turn pulls harder to the side than the tyres can hold', () => {
  for (const kind of KINDS) {
    const spec = VEHICLES[kind]
    for (let speed = 1; speed <= spec.topSpeed; speed++) assert.ok((speed * speed) / turnRadiusAt(speed, spec) <= 14.001, `${kind} at ${speed}`)
    assert.ok(wheelAngle(1, 0, spec) > wheelAngle(1, spec.topSpeed, spec), 'the front wheels turn less at high speed')
    assert.equal(wheelAngle(0, 5, spec), 0)
  }
})
