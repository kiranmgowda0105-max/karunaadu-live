import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cornerAt, findCorner, findFootpath } from '../src/game/fun/missionPlace.ts'
import { EDGES, roadGap } from '../src/game/world/network.ts'
import { AREAS } from '../src/game/world/plan.ts'

test('every direction at a corner is really on that side', () => {
  let corners = 0
  for (const edge of EDGES) {
    for (const forward of [true, false]) {
      const corner = cornerAt({ edge, forward })
      if (!corner) continue
      corners++
      const [fx, fz] = [-Math.sin(corner.heading), -Math.cos(corner.heading)]
      const [ex, ez] = forward ? edge.points.at(-1)! : edge.points[0]
      assert.ok(roadGap(corner.spot.x, corner.spot.z) > 0, 'the person stands on the road')
      for (const { direction, x, z } of corner.exits) {
        // Above 0 is left of someone who looks at the corner.
        const left = (x - ex) * fz - (z - ez) * fx
        if (direction === 'dir-left') assert.ok(left > 5)
        else if (direction === 'dir-right') assert.ok(left < -5)
        else assert.ok((x - ex) * fx + (z - ez) * fz > 8)
        assert.ok(roadGap(x, z) < 0, 'the light is not on a road')
      }
    }
  }
  assert.ok(corners > 40, `only ${corners} good corners`)
})

test('every area has a corner and a footpath for missions close by', () => {
  for (const { arrive, id } of AREAS) {
    const corner = findCorner(arrive.x, arrive.z)!
    assert.ok(Math.hypot(corner.spot.x - arrive.x, corner.spot.z - arrive.z) < 260, id)
    assert.ok(findCorner(arrive.x, arrive.z, 'dir-left')!.exits.some(({ direction }) => direction === 'dir-left'))
    const spot = findFootpath(arrive.x, arrive.z, () => true)!
    assert.ok(roadGap(spot.x, spot.z) > 0, id)
  }
})
