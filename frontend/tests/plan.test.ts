import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { EDGES, EXITS, NODES, roadGap } from '../src/game/world/network.ts'
import { areaAt, AREAS, groundHeight, KERB, SPEED_BREAKERS } from '../src/game/world/plan.ts'
import { endOf } from '../src/game/route.ts'

test('jumping to an area puts you on a road inside that area', () => {
  for (const area of AREAS) {
    assert.ok(roadGap(area.arrive.x, area.arrive.z) < -0.8, `${area.id} is not on a road`)
    assert.equal(areaAt(area.arrive.x, area.arrive.z).id, area.id)
  }
})

test('no dead ends, and every corner can be reached from every other corner', () => {
  NODES.forEach((_, i) => assert.ok(EXITS[i].length > 0, `nothing leaves corner ${i}`))
  const reached = (from: number) => {
    const seen = new Set([from])
    for (const node of seen) for (const way of EXITS[node]) seen.add(endOf(way))
    return seen.size
  }
  NODES.forEach((at, i) => assert.equal(reached(i), NODES.length, `stuck after corner ${i} at ${at}`))
})

test('no building stands on a road', () => {
  for (const id of ['centre', 'mgroad', 'indiranagar', 'koramangala', 'hsr', 'majestic']) {
    const { buildings } = JSON.parse(readFileSync(new URL(`../src/game/map/${id}.json`, import.meta.url), 'utf8'))
    for (const [kind, , outline] of buildings) {
      if (kind === 'roof') continue
      for (let i = 0; i < outline.length; i += 2) {
        const [x, z] = [outline[i] / 10, outline[i + 1] / 10]
        assert.ok(roadGap(x, z) > 0.9, `${id} ${kind} at ${x}, ${z}: ${roadGap(x, z)}`)
      }
    }
  }
})

test('the ground rises at footpaths and speed breakers', () => {
  assert.equal(groundHeight(-20, -100), KERB)
  assert.ok(SPEED_BREAKERS.length > 10 && EDGES.length > 300)
  for (const s of SPEED_BREAKERS) assert.ok(roadGap(s.x, s.z) < 0 && groundHeight(s.x, s.z) > KERB - 0.01)
})
