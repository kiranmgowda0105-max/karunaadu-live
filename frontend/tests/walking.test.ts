import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Obstacle } from '../src/game/collisions.ts'
import { RUN_SPEED, walk, WALK_SPEED, type Walker, type WalkInput } from '../src/game/walking.ts'

function run(input: Partial<WalkInput>, seconds: number, yaw = 0, obstacles: Obstacle[] = []) {
  const walker: Walker = { x: 0, z: 0, heading: 0, speed: 0 }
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

test('a person slides along a wall and never goes through it', () => {
  const wall: Obstacle = { kind: 'box', minX: -50, maxX: 50, minZ: -4, maxZ: -3 }
  const walker = run({ forward: 1, right: 1, run: true }, 4, 0, [wall])
  assert.ok(walker.z > -3 && walker.x > 8, `${walker.x}, ${walker.z}`)
})
