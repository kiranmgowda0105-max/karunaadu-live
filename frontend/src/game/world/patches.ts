// The buildings, parks and water of each area, read from the map files.
import centre from '../map/centre.json' with { type: 'json' }
import hsr from '../map/hsr.json' with { type: 'json' }
import indiranagar from '../map/indiranagar.json' with { type: 'json' }
import koramangala from '../map/koramangala.json' with { type: 'json' }
import majestic from '../map/majestic.json' with { type: 'json' }
import mgroad from '../map/mgroad.json' with { type: 'json' }
import type { AreaId } from './plan.ts'
import { unpack, type Point } from './network.ts'

export type Kind =
  | 'house' | 'shops' | 'cafe' | 'apartment' | 'office' | 'hotel' | 'market' | 'government' | 'school' | 'station' | 'roof'
  | 'hindu' | 'christian' | 'muslim' | 'jain' | 'sikh' | 'buddhist'
/** street lists the walls that face a footpath, closest first. */
export type Building = { kind: Kind; levels: number; outline: Point[]; street: number[]; name: string }
/** An outline followed by its holes. */
export type Region = Point[][]
export type Patch = {
  id: AreaId
  roads: Region[]; paths: Region[]; land: Region[]; green: Region[]; water: Region[]
  buildings: Building[]
  rails: { raised: boolean; points: Point[] }[]
  places: { kind: string; x: number; z: number; name: string }[]
}

type Raw = {
  roads: number[][][]; paths: number[][][]; land: number[][][]; green: number[][][]; water: number[][][]
  buildings: unknown[][]; rails: unknown[][]; places: unknown[][]
}

function read(id: AreaId, raw: Raw): Patch {
  const regions = (list: number[][][]) => list.map((region) => region.map(unpack))
  return {
    id,
    roads: regions(raw.roads), paths: regions(raw.paths), land: regions(raw.land), green: regions(raw.green), water: regions(raw.water),
    buildings: (raw.buildings as [Kind, number, number[], number[], string][]).map(([kind, levels, outline, street, name]) => ({ kind, levels, outline: unpack(outline), street, name })),
    rails: (raw.rails as [number, number[]][]).map(([raised, line]) => ({ raised: raised === 1, points: unpack(line) })),
    places: (raw.places as [string, number, number, string][]).map(([kind, x, z, name]) => ({ kind, x: x / 10, z: z / 10, name })),
  }
}

export const PATCHES: Patch[] = [
  read('centre', centre), read('mgroad', mgroad), read('indiranagar', indiranagar),
  read('koramangala', koramangala), read('hsr', hsr), read('majestic', majestic),
]

/** Is a place inside this shape, and not in one of its holes? */
export function inside(region: Region, x: number, z: number) {
  let hits = false
  for (const ring of region) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [[xi, zi], [xj, zj]] = [ring[i], ring[j]]
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hits = !hits
    }
  }
  return hits
}
