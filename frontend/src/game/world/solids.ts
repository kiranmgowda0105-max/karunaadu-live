import { boxAt, type Obstacle } from '../collisions.ts'
import type { MaterialName } from './materials.ts'
import type { Shape } from './kit.ts'

/** You can walk through leaves, light, wires and grass. */
const SOFT: ReadonlySet<MaterialName> = new Set<MaterialName>(['leaves', 'glow', 'wire', 'grass'])
/** Nobody can bump into what starts above their head. */
const OVERHEAD = 2.25

/**
 * The collision shape that belongs to a part of the city. Every part gets it at the moment it is drawn,
 * so nothing can be forgotten. Returns null for what can't stop anybody: paint on the road, fruit, roofs.
 */
export function solidOf(material: MaterialName, shape: Shape, x: number, y: number, z: number, w: number, h: number, d: number, turn: number): Obstacle | null {
  if (SOFT.has(material) || y > OVERHEAD) return null
  if (/^(scooter|bike)/.test(shape)) return boxAt(x, z, 0.7, 1.75, turn, y, y + 1.05)
  const top = y + h
  const [wide, thin] = [Math.max(w, d), Math.min(w, d)]
  if (top < 0.17 || (top < 0.4 && thin < 0.3) || (wide < 0.36 && h < 0.5) || (h < 0.12 && thin < 0.3)) return null
  if (shape === 'box' || shape === 'roof' || wide - thin > 0.1) return boxAt(x, z, w, d, turn, y, top)
  // A cone is thinner at the height where people touch it.
  return { kind: 'circle', x, z, r: Math.max(0.06, wide * (shape === 'cone' ? 0.3 : 0.48)), bottom: y, top }
}
