import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { CARDS } from '../src/game/kit/cards.ts'
import { edgeOf, Fitter, onPlot } from '../src/game/kit/fit.ts'
import { roadGap, unpack } from '../src/game/world/network.ts'
import type { Building } from '../src/game/world/patches.ts'
import { FOOTPATH, type AreaId } from '../src/game/world/plan.ts'

const AREAS: AreaId[] = ['indiranagar', 'koramangala', 'hsr', 'majestic']

/** The same numbers every time, so a failure can be looked at again. */
function dice(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

const placed = AREAS.map((id) => {
  const raw = JSON.parse(readFileSync(new URL(`../src/game/map/${id}.json`, import.meta.url), 'utf8'))
  const buildings: Building[] = raw.buildings.map(([kind, levels, outline, street, name]: [Building['kind'], number, number[], number[], string]) => ({ kind, levels, outline: unpack(outline), street, name }))
  const fitter = new Fitter(id, buildings, dice(77))
  const units = buildings.flatMap((building) => fitter.fit(building) ?? [])
  return { id, units, wanted: buildings.length }
})

test('almost every outline gets a model from Blender', () => {
  for (const { id, units, wanted } of placed) assert.ok(units.length > wanted * 0.9, `${id}: only ${units.length} for ${wanted}`)
})

test('no building stands on a road or a footpath', () => {
  for (const { id, units } of placed) for (const unit of units) for (const [x, z] of edgeOf(unit)) assert.ok(roadGap(x, z) >= FOOTPATH - 0.06, `${id}: ${unit.card} at ${unit.x | 0}, ${unit.z | 0}`)
})

test('no building stands in another one', () => {
  for (const { id, units } of placed) {
    units.forEach((a, i) => {
      for (const b of units.slice(i + 1)) {
        if (Math.hypot(a.x - b.x, a.z - b.z) > 40) continue
        const inside = edgeOf(a, 0.4).some(([x, z]) => onPlot(b, x, z, 0.4)) || edgeOf(b, 0.4).some(([x, z]) => onPlot(a, x, z, 0.4)) || onPlot(b, a.x, a.z)
        assert.ok(!inside, `${id}: ${a.card} and ${b.card} at ${a.x | 0}, ${a.z | 0}`)
      }
    })
  }
})

test('neighbours never look the same', () => {
  for (const { units } of placed) {
    units.forEach((a, i) => {
      for (const b of units.slice(i + 1)) assert.ok(a.card !== b.card || a.look !== b.look || Math.hypot(a.x - b.x, a.z - b.z) > 20, `two of ${a.card}`)
    })
  }
})

test('every model has four versions, a height and something solid', () => {
  for (const [name, card] of Object.entries(CARDS)) {
    assert.equal(card.looks.length, 4, name)
    assert.ok(card.h > 3 && card.solids.length > 0, name)
  }
})
