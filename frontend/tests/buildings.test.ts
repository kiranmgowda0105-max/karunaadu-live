import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { CARDS } from '../src/game/kit/cards.ts'
import { landmarksOf } from '../src/game/kit/landmarks.ts'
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
  const big = landmarksOf({
    id, buildings,
    rails: raw.rails.map(([raised, line]: [number, number[]]) => ({ raised: raised === 1, points: unpack(line) })),
    places: raw.places.map(([kind, x, z, name]: [string, number, number, string]) => ({ kind, x: x / 10, z: z / 10, name })),
    water: raw.water.map((region: number[][]) => region.map(unpack)),
  })
  const fitter = new Fitter(id, buildings, dice(77))
  fitter.reserve(big.units.filter((unit) => !unit.card.startsWith('metro-') && !CARDS[unit.card].at))
  const units = buildings.flatMap((building) => (big.done.has(building) ? [] : fitter.fit(building) ?? []))
  return { id, units, big: big.units, wanted: buildings.length - big.done.size }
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
    if (!card.set) assert.ok(card.h > 3 && card.solids.length > 0, name)
  }
})

test('every area has its landmark, and none stands on a road', () => {
  const wanted = { indiranagar: 'metro-station', koramangala: 'stadium', hsr: 'lake-deck', majestic: 'bus-station' }
  for (const { id, big } of placed) {
    assert.ok(big.some(({ card }) => card === wanted[id as keyof typeof wanted]), id)
    // The platforms and bridges are above the road, and Majestic's stations have their real outlines.
    for (const unit of big) {
      if (CARDS[unit.card].at || ['metro-station', 'metro-bridge'].includes(unit.card)) continue
      for (const [x, z] of edgeOf(unit)) assert.ok(roadGap(x, z) > 1.5, `${unit.card} at ${unit.x | 0}, ${unit.z | 0}: ${roadGap(x, z)}`)
    }
  }
})
