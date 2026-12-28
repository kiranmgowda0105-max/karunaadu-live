import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findWay, gapAhead, laneOf, startOf, endOf, Trail, wayAround } from '../src/game/route.ts'
import { EDGES, nearestRoad, roadGap } from '../src/game/world/network.ts'
import { AREAS } from '../src/game/world/plan.ts'

test('traffic never leaves the road, and moves smoothly', () => {
  let seed = 7
  const pick = <T>(list: T[]) => list[(seed = (seed * 16807) % 2147483647) % list.length]
  for (let i = 0; i < EDGES.length; i += 5) {
    const trail = new Trail({ edge: EDGES[i], forward: true }, 0, 1, pick)
    let last = trail.at()
    for (let d = 0; d < 400; d++) {
      trail.move(0.5)
      const spot = trail.at()
      assert.ok(roadGap(spot.x, spot.z) < 0.2, `off the road at ${spot.x.toFixed(1)}, ${spot.z.toFixed(1)}`)
      assert.ok(Math.hypot(spot.x - last.x, spot.z - last.z) < 1, `jump at ${spot.x}, ${spot.z}`)
      last = spot
    }
  }
})

test('traffic keeps left', () => {
  for (const edge of EDGES.filter((e) => !e.oneway && e.length > 40)) {
    for (const forward of [true, false]) {
      const lane = laneOf({ edge, forward })
      const spot = lane[Math.floor(lane.length / 2)]
      const road = nearestRoad(spot.x, spot.z)!
      if (road.edge !== edge) continue
      // Left of the driver is (-cos, sin) of the heading.
      const left = (spot.x - road.x) * -Math.cos(spot.heading) + (spot.z - road.z) * Math.sin(spot.heading)
      assert.ok(left > 0.8, `road ${edge.id}: ${left}`)
    }
  }
})

test('there is a legal drive between every two areas', () => {
  for (const from of AREAS) for (const to of AREAS) {
    if (from === to) continue
    const ways = findWay(from.arrive, to.arrive)
    assert.ok(ways.length > 1, `${from.id} to ${to.id}`)
    for (let i = 1; i < ways.length; i++) assert.equal(startOf(ways[i]), endOf(ways[i - 1]))
    for (const way of ways) assert.ok(way.forward || !way.edge.oneway, 'the wrong way down a one-way road')
  }
})

test('traffic sees things in front, but not beside or behind', () => {
  const me = { x: 0, z: 0, heading: 0 }
  assert.ok(Math.abs(gapAhead(me, 0.7, [{ x: 0, z: -8, r: 1 }], 16) - 7) < 0.001)
  assert.equal(gapAhead(me, 0.7, [{ x: 4, z: -8, r: 1 }, { x: 0, z: 5, r: 1 }], 16), 16)
})

test('traffic goes around a parked vehicle, but not around one beside its lane', () => {
  const me = { x: 0, z: 0, heading: 0 } // Facing north, so right is east.
  assert.equal(wayAround(me, 0.8, [], 12, 3), 0)
  assert.ok(Math.abs(wayAround(me, 0.8, [{ x: -0.5, z: -8, r: 0.8 }], 12, 3) - 1.65) < 1e-9)
  assert.equal(wayAround(me, 0.8, [{ x: -2.5, z: -8, r: 0.8 }], 12, 3), 0)
  assert.equal(wayAround(me, 0.8, [{ x: 0, z: -30, r: 0.8 }], 12, 3), 0)
  assert.ok(wayAround(me, 0.8, [{ x: 0, z: 2, r: 0.8 }], 12, 3) > 0) // Not back in before it has passed.
})
