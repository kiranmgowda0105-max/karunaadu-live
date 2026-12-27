import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aroundCorner, findStroll, onFootpath, reachOf, type Stroll } from '../src/game/people/footpaths.ts'
import { roadGap } from '../src/game/world/network.ts'
import { AREAS } from '../src/game/world/plan.ts'

let seed = 11
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

test('people stay off the road, also around corners', () => {
  let corners = 0
  for (const area of AREAS) for (let i = 0; i < 12; i++) {
    const found = findStroll(area.arrive.x, area.arrive.z, 5, 200, random)
    assert.ok(found, area.id)
    let stroll: Stroll = found.stroll
    for (let turns = 0; turns < 12; turns++) {
      const [from, to] = reachOf(stroll.edge)
      for (let s = from; s <= to; s += 2) {
        const { x, z } = onFootpath(stroll, s)
        assert.ok(roadGap(x, z) > 0.7, `on the road at ${x}, ${z}`)
      }
      const end = onFootpath(stroll, stroll.forward ? to : from)
      const next = aroundCorner(stroll)
      const [start, stop] = reachOf(next.edge)
      const begin = onFootpath(next, next.forward ? start : stop)
      const middle = roadGap((end.x + begin.x) / 2, (end.z + begin.z) / 2)
      if (next.edge !== stroll.edge) {
        corners++
        assert.ok(middle > -0.6, `cuts the corner by ${middle} at ${end.x}, ${end.z}`)
      }
      stroll = next
    }
  }
  assert.ok(corners > 300)
})
