import assert from 'node:assert/strict'
import { test } from 'node:test'
import { laneOf, Trail } from '../src/game/route.ts'
import { lightFor, SIGNAL_POSTS } from '../src/game/signals.ts'
import { EDGES } from '../src/game/world/network.ts'

test('crossing roads are never green together, and every light turns green', () => {
  assert.ok(SIGNAL_POSTS.length > 20, `${SIGNAL_POSTS.length} lights`)
  for (const { way } of SIGNAL_POSTS) {
    const node = way.forward ? way.edge.b : way.edge.a
    const seen = new Set<string>()
    for (let t = 0; t < 27; t += 0.5) {
      const light = lightFor(way, t)!
      seen.add(light)
      if (light === 'red') continue
      for (const other of SIGNAL_POSTS) {
        if ((other.way.forward ? other.way.edge.b : other.way.edge.a) !== node) continue
        // Straight across my road: must be red.
        if (Math.abs(Math.cos(other.heading - headingOf(way))) < 0.05) assert.equal(lightFor(other.way, t), 'red')
      }
    }
    assert.equal(seen.size, 3)
  }
})

const headingOf = (way: (typeof SIGNAL_POSTS)[0]['way']) => SIGNAL_POSTS.find((post) => post.way.edge === way.edge && post.way.forward === way.forward)!.heading

test('a trail knows where its next stop line is', () => {
  const edge = EDGES.find((each) => each.length > 80)!
  const trail = new Trail({ edge, forward: true }, 0)
  const lane = laneOf({ edge, forward: true })
  assert.equal(trail.nextStop(2)!.distance, lane.length - 1 - 2)
  trail.move(50)
  assert.ok(Math.abs(trail.nextStop(2)!.distance - (lane.length - 53)) < 0.01)
  assert.equal(trail.nextStop(2)!.way.edge, edge)
  trail.move(lane.length - 50)
  assert.notEqual(trail.nextStop(2)!.way.edge, edge)
})
