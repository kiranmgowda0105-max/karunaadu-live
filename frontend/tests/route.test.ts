import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gapAhead, LOOPS, Route } from '../src/game/route.ts'
import { onRoad } from '../src/game/world/plan.ts'

test('traffic never leaves the road, and moves smoothly', () => {
  for (const loop of LOOPS) {
    const route = new Route(loop)
    for (let d = 0; d < route.length; d += 0.5) {
      const { x, z } = route.at(d)
      assert.ok(onRoad(x, z), `off the road at ${x.toFixed(1)}, ${z.toFixed(1)}`)
      const next = route.at(d + 0.5)
      assert.ok(Math.hypot(next.x - x, next.z - z) < 0.6, `jump at ${x}, ${z}`)
    }
  }
})

test('traffic keeps left', () => {
  for (const loop of LOOPS) {
    const route = new Route(loop)
    const north = { x: loop.clockwise ? loop.west : loop.east }
    // Find a spot driving north and check it is west (left) of the middle of that road.
    for (let d = 0; d < route.length; d += 1) {
      const spot = route.at(d)
      if (Math.abs(spot.heading) < 0.001 && Math.abs(spot.x - north.x) < 6) assert.ok(spot.x < north.x)
    }
  }
})

test('traffic sees things in front, but not beside or behind', () => {
  const me = { x: 0, z: 0, heading: 0 }
  assert.ok(Math.abs(gapAhead(me, 0.7, [{ x: 0, z: -8, r: 1 }], 16) - 7) < 0.001)
  assert.equal(gapAhead(me, 0.7, [{ x: 4, z: -8, r: 1 }, { x: 0, z: 5, r: 1 }], 16), 16)
})
