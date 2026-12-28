import type { Counter } from '../buildings/shopFront.ts'
import { middleOf, raise } from '../buildings/raise.ts'
import { CARDS, placeOn, type Unit } from '../kit/cards.ts'
import { Fitter } from '../kit/fit.ts'
import { landmarksOf } from '../kit/landmarks.ts'
import { grow, stand } from '../kit/stand.ts'
import { dressRoads, type Hangout } from '../street/dressRoads.ts'
import { edgeWater, plantGreens } from '../street/greens.ts'
import { buildRails } from '../street/rails.ts'
import { buildMarks } from './ground.ts'
import type { CityKit } from './kit.ts'
import type { Point } from './network.ts'
import { PATCHES, type Patch } from './patches.ts'
import { AREAS } from './plan.ts'
import { seededRandom } from './textures.ts'

/** Street furniture has a different accent colour in neighbouring areas. */
const LOOKS = 4

const plotOf = (unit: Unit) => {
  const [w, d] = [CARDS[unit.card].w / 2, CARDS[unit.card].d / 2]
  return [placeOn(unit, -w, -d), placeOn(unit, w, -d), placeOn(unit, w, d), placeOn(unit, -w, d)]
}

/** The map sometimes has two outlines on top of each other. Half a metre inside its own corners is a building already? Then skip it. */
function inAnother(kit: CityKit, outline: Point[]) {
  const [mx, mz] = middleOf(outline)
  return outline.some(([x, z]) => {
    const share = 0.5 / Math.max(0.5, Math.hypot(mx - x, mz - z))
    return kit.covered(x + (mx - x) * share, z + (mz - z) * share)
  })
}

/**
 * Fills one area with everything that stands on the ground, a little at a time. add places a model from Blender.
 * The game uses this, and so does the check in tools/check-city.ts.
 */
export function* fillArea(kit: CityKit, patch: Patch, add: (unit: Unit) => void): Generator<void, { counters: Counter[]; hangouts: Hangout[] }> {
  const counters: Counter[] = []
  const { x, z } = AREAS.find((area) => area.id === patch.id)!
  // Solid things that are on the map come first, so trees and lamps keep out of their way.
  const fitter = new Fitter(patch.id, patch.buildings, seededRandom(Math.abs(Math.round(x + z)) + 5), patch.rails)
  const { units: big, done } = landmarksOf(patch)
  fitter.reserve(big.filter((unit) => !unit.card.startsWith('metro-') && !CARDS[unit.card].at))
  const look = PATCHES.findIndex(({ id }) => id === patch.id) % LOOKS
  kit.place = (unit) => {
    add({ ...unit, look })
    grow(kit, unit)
  }
  for (const unit of big) {
    add(unit)
    stand(kit, unit, counters)
    // The way to the gate of the lake stays open.
    if (unit.card === 'lake-gate') kit.clearings.push((px, pz) => Math.hypot(px - unit.x, pz - unit.z) < 8)
    // Nothing grows on its plot. The platforms are high above the street, and the big stations cover their outlines.
    if (!CARDS[unit.card].at && unit.card !== 'metro-station') kit.cover(plotOf(unit))
  }
  for (const building of done) kit.cover(building.outline)
  yield
  const residents: Hangout[] = []
  for (const building of patch.buildings) {
    if (done.has(building)) continue
    const units = fitter.fit(building)
    if (units) {
      if (units.length) kit.cover(building.outline)
      for (const unit of units) {
        add(unit)
        stand(kit, unit, counters)
        kit.cover(plotOf(unit))
        // Friends who live in a PG stand and talk in front of it.
        if (unit.card.startsWith('pg-')) {
          const [px, pz] = placeOn(unit, -1.9, CARDS[unit.card].d / 2 - 1)
          residents.push({ kind: 'pg', x: px, z: pz, turn: unit.turn })
        }
      }
    } else if (!fitter.underLine(building) && !inAnother(kit, building.outline)) raise(kit, building, patch.id, counters)
    yield
  }
  edgeWater(kit, patch, big.some(({ card }) => card === 'lake-walk'))
  buildRails(kit, patch, big.some(({ card }) => card === 'metro-station'))
  yield
  // The wall at the edge of the city stands before anything is planted, so nothing grows through it.
  buildMarks(kit, patch.id)
  yield
  const hangouts = yield* dressRoads(kit, patch.id)
  yield* plantGreens(kit, patch)
  return { counters, hangouts: [...residents, ...hangouts] }
}
