import assert from 'node:assert/strict'
import { test } from 'node:test'
import { areaAt, AREAS, BLOCKS, groundHeight, KERB, onRoad, ROADS, SPEED_BREAKERS } from '../src/game/world/plan.ts'

test('jumping to an area puts you on a road inside that area', () => {
  for (const area of AREAS) {
    assert.ok(onRoad(area.arrive.x, area.arrive.z), `${area.id} is not on a road`)
    assert.equal(areaAt(area.arrive.x, area.arrive.z).id, area.id)
  }
})

test('every road can be reached from every other road', () => {
  const meets = (a: (typeof ROADS)[0], b: (typeof ROADS)[0]) =>
    a.axis !== b.axis && a.at >= b.from && a.at <= b.to && b.at >= a.from && b.at <= a.to
  const seen = new Set([ROADS[0]])
  for (const road of seen) for (const other of ROADS) if (meets(road, other)) seen.add(other)
  assert.equal(seen.size, ROADS.length)
})

test('no block covers a road, and no two blocks overlap', () => {
  for (const b of BLOCKS) {
    for (let x = b.minX + 0.5; x < b.maxX; x += 4) for (let z = b.minZ + 0.5; z < b.maxZ; z += 4) assert.ok(!onRoad(x, z), `${b.key} at ${x},${z}`)
    for (const c of BLOCKS) if (c !== b) assert.ok(b.maxX <= c.minX || c.maxX <= b.minX || b.maxZ <= c.minZ || c.maxZ <= b.minZ, `${b.key} and ${c.key}`)
  }
})

test('the ground rises at footpaths and speed breakers', () => {
  assert.equal(groundHeight(-20, 20), KERB)
  for (const s of SPEED_BREAKERS) assert.ok(onRoad(s.x, s.z) && groundHeight(s.x, s.z) > KERB - 0.01)
})
