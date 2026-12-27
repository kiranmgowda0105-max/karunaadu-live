import type { CityKit } from './kit.ts'
import type { Block, Side } from './plan.ts'
import { Site, type Builder } from './site.ts'

/** Space for people between the kerb and the buildings. */
export const FOOTPATH = 4.4

export type Recipe = {
  /** Gives the next building for a side of the block. */
  next: (side: Side) => Builder
  /** Things along the kerb, called about every "every" metres. */
  street: (x: number, z: number, side: Side, index: number) => void
  every: number
  /** Empty space between neighbours. */
  gap: number
}

/** Lines up buildings along every side of a block that has a street. */
export function fillBlock(kit: CityKit, block: Block, recipe: Recipe) {
  const { minX, maxX, minZ, maxZ, streets } = block
  const depthOf: Record<Side, number> = { north: 0, east: 0, south: 0, west: 0 }

  // North and south sides take the corners. East and west sides fill what is left between them.
  for (const side of ['north', 'south', 'west', 'east'] as const) {
    if (!streets.includes(side)) continue
    const alongX = side === 'north' || side === 'south'
    const from = alongX ? minX + (streets.includes('west') ? FOOTPATH : 1) : minZ + startOf(depthOf.north, streets.includes('north'))
    const to = alongX ? maxX - (streets.includes('east') ? FOOTPATH : 1) : maxZ - startOf(depthOf.south, streets.includes('south'))

    // Choose buildings until the side is full, then spread the spare metres between them.
    const row: Builder[] = []
    let used = 0
    for (let tries = 0; tries < 30; tries++) {
      const builder = recipe.next(side)
      const width = builder.width + (row.length ? recipe.gap : 0)
      if (used + width > to - from) continue
      row.push(builder)
      used += width
    }
    const spare = (to - from - used) / Math.max(1, row.length)
    let at = from
    for (const builder of row) {
      const middle = at + spare / 2 + builder.width / 2
      const inward = FOOTPATH + builder.depth / 2
      if (side === 'north') builder.build(new Site(kit, middle, minZ + inward, side))
      if (side === 'south') builder.build(new Site(kit, middle, maxZ - inward, side))
      if (side === 'west') builder.build(new Site(kit, minX + inward, middle, side))
      if (side === 'east') builder.build(new Site(kit, maxX - inward, middle, side))
      depthOf[side] = Math.max(depthOf[side], builder.depth)
      at += builder.width + recipe.gap + spare
    }
    lineStreet(block, side, recipe)
  }
}

function startOf(depth: number, hasStreet: boolean) {
  return hasStreet ? FOOTPATH + depth + 1.5 : 1
}

/** Trees, lamps and poles stand near the kerb, away from the corners. */
export function lineStreet({ minX, maxX, minZ, maxZ }: Block, side: Side, { street, every }: Pick<Recipe, 'street' | 'every'>) {
  const alongX = side === 'north' || side === 'south'
  const [from, to] = alongX ? [minX + 7, maxX - 7] : [minZ + 7, maxZ - 7]
  const count = Math.max(1, Math.round((to - from) / every))
  for (let i = 0; i <= count; i++) {
    const at = from + ((to - from) * i) / count
    if (side === 'north') street(at, minZ + 1.1, side, i)
    if (side === 'south') street(at, maxZ - 1.1, side, i)
    if (side === 'west') street(minX + 1.1, at, side, i)
    if (side === 'east') street(maxX - 1.1, at, side, i)
  }
}
