import type { SignText } from '../signs.ts'
import type { CityKit, Shape } from './kit.ts'
import type { MaterialName } from './materials.ts'
import { KERB, type Side } from './plan.ts'

/** Which way "out to the street" is, for each side of a block. */
const OUT: Record<Side, [number, number]> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }

/**
 * A plot of land facing a street. Buildings are written once as if they face the reader
 * (across = left to right, out = towards the street), and the site turns them the right way.
 */
export class Site {
  readonly kit: CityKit
  readonly x: number
  readonly z: number
  readonly face: Side
  private readonly turn: number

  constructor(kit: CityKit, x: number, z: number, face: Side) {
    this.kit = kit
    this.x = x
    this.z = z
    this.face = face
    this.turn = Math.atan2(OUT[face][0], OUT[face][1])
  }

  at(across: number, out: number): [number, number] {
    const [ox, oz] = OUT[this.face]
    return [this.x + oz * across + ox * out, this.z - ox * across + oz * out]
  }

  add(material: MaterialName, shape: Shape, across: number, y: number, out: number, w: number, h: number, d: number, color?: number) {
    const [x, z] = this.at(across, out)
    this.kit.add(material, shape, x, y + KERB, z, w, h, d, color, this.turn)
  }

  sign(text: SignText, across: number, y: number, out: number, w: number, h: number) {
    const [x, z] = this.at(across, out)
    this.kit.sign(text, x, y + KERB, z, w, h, this.turn)
  }

  /** A sign that sticks out from the wall and can be read from both directions. */
  sideSign(text: SignText, across: number, y: number, out: number, w: number, h: number) {
    const [x, z] = this.at(across, out)
    this.kit.sign(text, x, y + KERB, z, w, h, this.turn + Math.PI / 2)
    this.kit.sign(text, x, y + KERB, z, w, h, this.turn - Math.PI / 2)
  }

  wall(across: number, out: number, w: number, d: number, height?: number) {
    const [x, z] = this.at(across, out)
    const sideways = this.face === 'east' || this.face === 'west'
    this.kit.wall(x, z, sideways ? d : w, sideways ? w : d, height)
  }

  post(across: number, out: number, r: number) {
    this.kit.post(...this.at(across, out), r)
  }
}

/** Something that can stand on a plot. Width runs along the street. */
export type Builder = { width: number; depth: number; build: (site: Site) => void }
