// Areas, places to start from, and how high the ground is. No graphics, so tests can use it too.
// x grows to the east and z grows to the south. 1 unit is 1 metre.
import { PATCHES } from './patches.ts'
import { EDGES, nearestRoad, roadGap, walkLine } from './network.ts'

export type AreaId = 'centre' | 'mgroad' | 'indiranagar' | 'koramangala' | 'hsr' | 'majestic'
export type Place = { x: number; z: number; heading: number }
export type Area = {
  id: AreaId; kannada: string; english: string; color: string
  /** The middle of the area. Each area is about 530 metres wide. */
  x: number; z: number
  arrive: Place
  landmark: { x: number; z: number; name: string }
}

export const AREA_HALF = 275

/** A place in the left lane of the closest road. hint is the direction you would like to face. */
export function stopOnRoad(x: number, z: number, hint: number, side = 0.5): Place {
  const road = nearestRoad(x, z)
  if (!road) return { x, z, heading: hint }
  let heading = Math.atan2(-road.dx, -road.dz)
  if (!road.edge.oneway && Math.cos(heading - hint) < 0) heading += Math.PI
  // India drives on the left.
  const left = road.edge.oneway ? road.edge.half * (side - 0.5) * 2 : road.edge.half * side
  return { x: road.x - Math.cos(heading) * left, z: road.z + Math.sin(heading) * left, heading }
}

const area = (
  id: AreaId, kannada: string, english: string, color: string, x: number, z: number,
  arrive: [number, number, number], landmark: [number, number, string],
): Area => ({ id, kannada, english, color, x, z, arrive: stopOnRoad(...arrive), landmark: { x: landmark[0], z: landmark[1], name: landmark[2] } })

const [NORTH, SOUTH, EAST] = [0, Math.PI, -Math.PI / 2]
export const AREAS: Area[] = [
  area('centre', 'ಬೆಂಗಳೂರು ಕೇಂದ್ರ', 'City Centre', '#c9a36a', 0, 0, [60, 12, EAST], [-22, -141, 'Vidhana Soudha']),
  area('mgroad', 'ಎಂ.ಜಿ. ರಸ್ತೆ', 'MG Road', '#c98d4a', 690, 90, [640, 100, EAST], [735, 26, 'Metro station']),
  area('indiranagar', 'ಇಂದಿರಾನಗರ', 'Indiranagar', '#d9775f', 1380, -20, [1412, 76, NORTH], [1250, -66, 'Metro line']),
  area('koramangala', 'ಕೋರಮಂಗಲ', 'Koramangala', '#a58a5b', 1040, 760, [984, 674, SOUTH], [1090, 800, '80 Feet Road']),
  area('hsr', 'ಎಚ್‌ಎಸ್‌ಆರ್ ಲೇಔಟ್', 'HSR Layout', '#7f9fa8', 1380, 1460, [1278, 1454, NORTH], [1480, 1460, 'Agara Lake']),
  area('majestic', 'ಮೆಜೆಸ್ಟಿಕ್', 'Majestic', '#a9688f', -690, 0, [-796, 22, NORTH], [-640, -90, 'Bus station']),
]

export function areaAt(x: number, z: number): Area {
  let best = AREAS[0]
  let distance = Infinity
  for (const each of AREAS) {
    const far = Math.max(Math.abs(x - each.x), Math.abs(z - each.z))
    if (far < distance) [best, distance] = [each, far]
  }
  return best
}

export const KERB = 0.16
export const ROAD_TOP = 0.05
export const FOOTPATH = 2.6

export type SpeedBreaker = { x: number; z: number; dx: number; dz: number; half: number }
export const BREAKER_HALF = 1.1
export const BREAKER_HEIGHT = 0.11
/** Small humps in the middle of longer quiet roads. */
export const SPEED_BREAKERS: SpeedBreaker[] = []
for (const edge of EDGES) {
  if (edge.half > 4 || edge.length < 75 || edge.id % 2) continue
  walkLine(edge.points, edge.length / 2, edge.length, (x, z, dx, dz) => SPEED_BREAKERS.push({ x, z, dx, dz, half: edge.half }))
}

/** Rounded street corners reach at most this far past the straight edge of a road. */
const CORNER = 6
const ROW = 4
/** The sides of the drawn roads, sorted into rows from north to south so that a place is checked against only a few. */
let rows: Map<number, [number, number, number, number][]> | null = null

/** Is this place inside the road as it is drawn, with its rounded corners? */
function onDrawnRoad(x: number, z: number) {
  if (!rows) {
    rows = new Map()
    for (const ring of PATCHES.flatMap((patch) => patch.roads.flat())) ring.forEach(([x1, z1], i) => {
      const [x2, z2] = ring[(i + 1) % ring.length]
      for (let row = Math.floor(Math.min(z1, z2) / ROW); row <= Math.floor(Math.max(z1, z2) / ROW); row++) {
        const list = rows!.get(row)
        if (list) list.push([x1, z1, x2, z2])
        else rows!.set(row, [[x1, z1, x2, z2]])
      }
    })
  }
  let hits = false
  for (const [x1, z1, x2, z2] of rows.get(Math.floor(z / ROW)) ?? []) if (z1 > z !== z2 > z && x < ((x2 - x1) * (z - z1)) / (z2 - z1) + x1) hits = !hits
  return hits
}

/** How high the ground is: road, speed breaker or raised footpath. */
export function groundHeight(x: number, z: number) {
  const gap = roadGap(x, z)
  if (gap >= CORNER || (gap >= 0 && !onDrawnRoad(x, z))) return KERB
  for (const b of SPEED_BREAKERS) {
    const [ox, oz] = [x - b.x, z - b.z]
    const along = ox * b.dx + oz * b.dz
    if (Math.abs(along) < BREAKER_HALF && Math.abs(ox * b.dz - oz * b.dx) < b.half) {
      return ROAD_TOP + BREAKER_HEIGHT * Math.cos((along / BREAKER_HALF) * (Math.PI / 2))
    }
  }
  return ROAD_TOP
}

/** In these areas the open land is lawn. Elsewhere it is paved. */
export const GRASSY = new Set<AreaId>(['centre', 'hsr'])
