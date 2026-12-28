import type { AreaId } from '../world/plan.ts'

export type P = [x: number, y: number, z: number]
/** The camera glides from one place to another while it looks from one point to another. */
export type Glide = { area: AreaId; seconds: number; from: P; to: P; lookFrom: P; lookTo: P; wide?: number }

/** Shot 2. Together exactly 20 seconds. */
export const CITY: Glide[] = [
  { area: 'centre', seconds: 4, from: [40, 9, 20], to: [14, 13, -14], lookFrom: [-22, 14, -141], lookTo: [-22, 18, -141] },
  { area: 'centre', seconds: 3, from: [60, 2.6, -11], to: [48, 4.6, -15], lookFrom: [49.3, 5.2, -32], lookTo: [49.3, 6, -32] },
  { area: 'mgroad', seconds: 3.4, from: [636, 7, 111], to: [647, 5.8, 111], lookFrom: [716, 3, 108], lookTo: [724, 3, 108] },
  { area: 'koramangala', seconds: 3.2, from: [1040, 12, 698], to: [1036, 9.5, 710], lookFrom: [1040, 2, 780], lookTo: [1034, 2, 780] },
  { area: 'hsr', seconds: 3, from: [1274, 9, 1482], to: [1275, 10, 1466], lookFrom: [1290, 2, 1400], lookTo: [1296, 1, 1392] },
  { area: 'majestic', seconds: 3.4, from: [-757, 3, -39], to: [-745, 3.8, -44], lookFrom: [-690, 3, -68], lookTo: [-684, 3, -72] },
]
/** Shot 3. The camera keeps drifting after this, so you can hold the title as long as you like. */
export const TITLE: Glide = { area: 'centre', seconds: 14, from: [70, 34, 60], to: [30, 40, 20], lookFrom: [-22, 16, -141], lookTo: [-22, 16, -141] }

/** Shot 1: where the newcomer stands, and which way he looks. */
export const LOST = { x: -690, z: -40, heading: 0 }
export const LOST_SECONDS = 18
/** What people around him say. All of these have a saved voice. */
export const LOST_LINES = ['slang-whatsup', 'slang-coming', 'talk-2a', 'tea-news', 'slang-watch', 'talk-2b', 'slang-oota', 'tea-rent', 'slang-adjust', 'cricket-ball', 'tea-really', 'wedding-eat', 'slang-tension', 'talk-4a', 'fight-first', 'talk-4b']
