// The map as plain data: roads, blocks and areas. No graphics, so tests and the minimap can use it too.
// x grows to the east and z grows to the south. 1 unit is 1 metre, but distances are squeezed.

export type AreaId = 'centre' | 'indiranagar' | 'koramangala' | 'hsr' | 'majestic'
export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number }
export type Place = { x: number; z: number; heading: number }

export type Area = Rect & { id: AreaId; kannada: string; english: string; color: string; arrive: Place; landmark: { x: number; z: number; name: string } }

const WEST = Math.PI / 2
const EAST = -Math.PI / 2

export const AREAS: Area[] = [
  {
    id: 'centre', kannada: 'ಬೆಂಗಳೂರು ಕೇಂದ್ರ', english: 'City Centre', color: '#c9a36a',
    minX: -125, maxX: 125, minZ: -115, maxZ: 205,
    arrive: { x: -3.4, z: 142, heading: 0 }, landmark: { x: 0, z: -46, name: 'Karunaadu Soudha' },
  },
  {
    id: 'indiranagar', kannada: 'ಇಂದಿರಾನಗರ', english: 'Indiranagar', color: '#d9775f',
    minX: 125, maxX: 455, minZ: -115, maxZ: 205,
    arrive: { x: 190, z: 76.5, heading: EAST }, landmark: { x: 305, z: 80, name: 'Metro station' },
  },
  {
    id: 'koramangala', kannada: 'ಕೋರಮಂಗಲ', english: 'Koramangala', color: '#6f9a5b',
    minX: -45, maxX: 455, minZ: 205, maxZ: 450,
    arrive: { x: 185, z: 326.5, heading: EAST }, landmark: { x: 305, z: 290, name: 'The old banyan' },
  },
  {
    id: 'hsr', kannada: 'ಎಚ್‌ಎಸ್‌ಆರ್ ಲೇಔಟ್', english: 'HSR Layout', color: '#5b94a8',
    minX: 135, maxX: 455, minZ: 450, maxZ: 725,
    arrive: { x: 173.5, z: 470, heading: Math.PI }, landmark: { x: 345, z: 630, name: 'The lake' },
  },
  {
    id: 'majestic', kannada: 'ಮೆಜೆಸ್ಟಿಕ್', english: 'Majestic', color: '#a9688f',
    minX: -435, maxX: -125, minZ: -115, maxZ: 205,
    arrive: { x: -185, z: 83.5, heading: WEST }, landmark: { x: -290, z: 40, name: 'Bus stand' },
  },
]

/** A straight road. "x" roads run north to south at one x. "z" roads run west to east at one z. */
export type Road = { axis: 'x' | 'z'; at: number; from: number; to: number; half: number }

const MAIN = 7
const SIDE = 5.5
const road = (axis: Road['axis'], at: number, from: number, to: number, half: number): Road => ({ axis, at, from, to, half })

export const ROADS: Road[] = [
  road('z', 0, -410, 430, MAIN), road('z', 80, -410, 430, MAIN), road('z', 160, -410, 430, MAIN),
  // Majestic
  road('x', -410, 0, 160, SIDE), road('x', -330, 0, 160, SIDE), road('x', -250, 0, 160, SIDE), road('x', -170, 0, 160, SIDE),
  // Centre. The middle road carries on south towards Koramangala.
  road('x', -80, 0, 160, MAIN), road('x', 0, 0, 330, MAIN), road('x', 80, 0, 160, MAIN),
  // The eastern roads join Indiranagar, Koramangala and HSR.
  road('x', 170, 0, 700, MAIN), road('x', 350, 0, 560, MAIN), road('x', 430, 0, 700, SIDE),
  road('x', 260, 0, 160, SIDE), road('x', 260, 250, 700, SIDE),
  road('z', 250, 170, 430, SIDE), road('z', 330, 0, 430, MAIN), road('z', 410, 170, 430, SIDE),
  road('z', 490, 170, 430, MAIN), road('z', 560, 170, 430, SIDE), road('z', 630, 170, 260, SIDE), road('z', 700, 170, 430, SIDE),
]

export type Side = 'north' | 'east' | 'south' | 'west'
/** Land between roads. streets says which sides have a road to face. */
export type Block = Rect & { area: AreaId; key: string; streets: Side[] }

/** The road along this line that covers the whole stretch, if there is one. */
function roadAlong(axis: Road['axis'], at: number, from: number, to: number) {
  return ROADS.find((r) => r.axis === axis && r.at === at && r.from <= from && r.to >= to)
}

function makeBlock(area: AreaId, x0: number, x1: number, z0: number, z1: number): Block {
  const north = roadAlong('z', z0, x0, x1)
  const south = roadAlong('z', z1, x0, x1)
  const west = roadAlong('x', x0, z0, z1)
  const east = roadAlong('x', x1, z0, z1)
  const streets: Side[] = []
  if (north) streets.push('north')
  if (south) streets.push('south')
  if (west) streets.push('west')
  if (east) streets.push('east')
  return {
    area, key: `${x0},${z0}`, streets,
    minX: x0 + (west?.half ?? 0), maxX: x1 - (east?.half ?? 0),
    minZ: z0 + (north?.half ?? 0), maxZ: z1 - (south?.half ?? 0),
  }
}

function makeBlocks() {
  const blocks: Block[] = []
  const add = (area: AreaId, xs: number[], zs: number[]) => {
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) blocks.push(makeBlock(area, xs[i], xs[i + 1], zs[j], zs[j + 1]))
  }
  add('majestic', [-410, -330, -250, -170], [-52, 0, 80, 160, 200])
  add('majestic', [-170, -80], [-52, 0, 80, 160, 200])
  add('centre', [-80, 0, 80], [0, 80, 160])
  add('centre', [-80, 0], [160, 200])
  add('indiranagar', [80, 170, 260, 350, 430], [-52, 0, 80, 160])
  add('koramangala', [0, 170], [160, 330])
  add('koramangala', [170, 350], [160, 250])
  add('koramangala', [350, 430], [160, 250])
  add('koramangala', [170, 260, 350, 430], [250, 330, 410, 490])
  add('hsr', [170, 260, 350, 430], [490, 560])
  add('hsr', [170, 260], [560, 630, 700])
  add('hsr', [260, 430], [560, 700])
  return blocks
}

export const BLOCKS = makeBlocks()

/** The edge of the world, as corners joined by hedges. */
export const EDGE: [number, number][] = [
  [-435, -115], [455, -115], [455, 725], [135, 725], [135, 365], [-45, 365], [-45, 210], [-435, 210],
]

export const KERB = 0.16
export const ROAD_TOP = 0.05

export type SpeedBreaker = { x: number; z: number; axis: Road['axis'] }
/** Small humps across quiet roads. */
export const SPEED_BREAKERS: SpeedBreaker[] = [
  { x: 0, z: 118, axis: 'x' }, { x: 170, z: 215, axis: 'x' }, { x: 260, z: 290, axis: 'x' }, { x: 260, z: 370, axis: 'x' },
  { x: 215, z: 560, axis: 'z' }, { x: 260, z: 525, axis: 'x' }, { x: 350, z: 525, axis: 'x' }, { x: -330, z: 120, axis: 'x' },
  { x: 215, z: 250, axis: 'z' }, { x: 260, z: 120, axis: 'x' },
]
const BREAKER_HALF = 1.1
export const BREAKER_HEIGHT = 0.11

/** Roads reach a little past their last crossing, so corners are filled in. */
export const ROAD_END = SIDE

export function onRoad(x: number, z: number) {
  return ROADS.some((r) => {
    const [across, along] = r.axis === 'x' ? [x, z] : [z, x]
    return Math.abs(across - r.at) < r.half && along > r.from - ROAD_END && along < r.to + ROAD_END
  })
}

/** How high the ground is: road, raised footpath, speed breaker or grass. */
export function groundHeight(x: number, z: number) {
  if (onRoad(x, z)) {
    for (const b of SPEED_BREAKERS) {
      const along = b.axis === 'x' ? z - b.z : x - b.x
      const across = b.axis === 'x' ? x - b.x : z - b.z
      if (Math.abs(across) < MAIN && Math.abs(along) < BREAKER_HALF) {
        return ROAD_TOP + BREAKER_HEIGHT * Math.cos((along / BREAKER_HALF) * (Math.PI / 2))
      }
    }
    return ROAD_TOP
  }
  return BLOCKS.some((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) ? KERB : 0
}

export function areaAt(x: number, z: number): Area {
  return AREAS.find((a) => x >= a.minX && x < a.maxX && z >= a.minZ && z < a.maxZ) ?? AREAS[0]
}
