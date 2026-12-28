import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boxAt, prismOf, standingHeight, type Obstacle } from '../src/game/collisions.ts'
import { FAST_SPEED, RUN_SPEED, walk, WALK_SPEED, type Walker, type WalkInput } from '../src/game/walking.ts'

function run(input: Partial<WalkInput>, seconds: number, yaw = 0, obstacles: Obstacle[] = [], start: Partial<Walker> = {}) {
  const walker: Walker = { x: 0, y: 0, z: 0, heading: 0, speed: 0, fall: 0, ...start }
  for (let i = 0; i < seconds * 60; i++) walk(walker, { forward: 0, right: 0, run: false, ...input }, yaw, obstacles, 1 / 60)
  return walker
}

test('forward goes where the camera looks', () => {
  assert.ok(run({ forward: 1 }, 2).z < -3)
  assert.ok(run({ forward: 1 }, 2, Math.PI / 2).x < -3, 'camera facing west')
  assert.ok(run({ right: 1 }, 2).x > 3, 'right is east when facing north')
})

test('running is faster, and diagonal is not a shortcut', () => {
  assert.ok(Math.abs(run({ forward: 1 }, 2).speed - WALK_SPEED) < 0.05)
  assert.ok(Math.abs(run({ forward: 1, right: 1, run: true }, 2).speed - RUN_SPEED) < 0.05)
})

test('a fast walk is between walking and running', () => {
  const { speed } = run({ forward: 1, fast: true }, 2)
  assert.ok(Math.abs(speed - FAST_SPEED) < 0.05 && speed > WALK_SPEED + 0.5 && speed < RUN_SPEED - 1)
  assert.ok(Math.abs(run({ forward: 1, fast: true, run: true }, 2).speed - RUN_SPEED) < 0.05, 'Shift still runs')
})

test('a person slides along a wall and never goes through it', () => {
  const wall: Obstacle = boxAt(0, -3.5, 100, 1)
  const walker = run({ forward: 1, right: 1, run: true }, 4, 0, [wall])
  assert.ok(walker.z > -3 && walker.x > 8, `${walker.x}, ${walker.z}`)
})

/** Ten steps of 17 cm going north, then a platform. */
const STAIRS: Obstacle[] = [...Array.from({ length: 10 }, (_, i) => boxAt(0, -2 - i * 0.35 - 5, 10, 10, 0, -1, (i + 1) * 0.17)), boxAt(0, -11, 10, 0.4, 0, 1.7, 6)]

test('stairs are climbed and walked down again, with the feet on every step', () => {
  const up = run({ forward: 1, run: true }, 3, 0, STAIRS)
  assert.ok(Math.abs(up.y - 1.7) < 0.01, `stands at ${up.y}`)
  assert.ok(up.z > -10.8 && up.z < -5, 'stops at the wall on the platform')
  const down = run({ forward: 1 }, 6, Math.PI, STAIRS, { z: -8, y: 1.7, heading: Math.PI })
  assert.ok(down.y === 0 && down.z > 0, `${down.y}, ${down.z}`)
})

test('a high edge is a wall from below and a fall from above', () => {
  const block = boxAt(0, -5, 10, 6, 0, 0, 1.2)
  assert.equal(run({ forward: 1, run: true }, 3, 0, [block]).y, 0)
  const walker = run({ forward: 1, run: true }, 0.5, Math.PI, [block], { z: -3, y: 1.2, heading: Math.PI })
  assert.ok(walker.y > 0 && walker.y < 1.2 && walker.fall > 0, `in the air at ${walker.y}`)
  const landed = run({ forward: 1, run: true }, 3, Math.PI, [block], { z: -3, y: 1.2, heading: Math.PI })
  assert.ok(landed.y === 0 && landed.fall === 0)
})

test('nobody runs through any shape from any side, or into the roof above', () => {
  const shapes: Obstacle[] = [boxAt(0, -4, 3, 0.1, 0.4), { kind: 'circle', x: 0, z: -4, r: 0.12 }, { kind: 'wall', x1: -3, z1: -4.5, x2: 3, z2: -3.5 }, prismOf([[-2, -3], [-2, -6], [2, -6], [2, -4]], 0, 9)]
  for (const shape of shapes) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const start = { x: Math.sin(a) * 8, z: -4 + Math.cos(a) * 8, heading: a }
      const walker: Walker = { y: 0, speed: 5, fall: 0, ...start }
      for (let n = 0; n < 240; n++) {
        walk(walker, { forward: 1, right: 0, run: true }, a, [shape], 1 / 60)
        assert.ok(walk({ ...walker, speed: 0 }, { forward: 0, right: 0, run: false }, 0, [shape], 0) < 0.35)
      }
    }
  }
  const under = run({ forward: 1 }, 4, 0, [boxAt(0, -4, 4, 4, 0, 2.5, 3)])
  assert.ok(under.z < -5 && under.y === 0, 'walks below a roof')
})

test('someone who appears on a platform stands on top of it', () => {
  assert.ok(Math.abs(standingHeight(0, -9, 0, STAIRS, () => 0) - 1.7) < 0.01)
  assert.equal(standingHeight(0, 5, 0, STAIRS, () => 0), 0)
})
