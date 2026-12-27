import type { SignText } from '../signs.ts'
import type { CityKit, Shape } from './kit.ts'
import type { MaterialName } from './materials.ts'
import { KERB } from './plan.ts'

/**
 * A wall that faces a street. Shop fronts, balconies and signs are written once as if they face
 * the reader (across = left to right, out = towards the street), and the site turns them the right way.
 */
export class Site {
  readonly kit: CityKit
  readonly x: number
  readonly z: number
  /** The direction towards the street. 0 is south. */
  readonly turn: number
  readonly width: number

  constructor(kit: CityKit, x: number, z: number, turn: number, width: number) {
    this.kit = kit
    this.x = x
    this.z = z
    this.turn = turn
    this.width = width
  }

  at(across: number, out: number): [number, number] {
    const [ox, oz] = [Math.sin(this.turn), Math.cos(this.turn)]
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
    for (const way of [1, -1]) this.kit.sign(text, x, y + KERB, z, w, h, this.turn + (way * Math.PI) / 2)
  }

  /** A solid box, turned with the wall. */
  wall(across: number, out: number, w: number, d: number, height?: number) {
    const corners = [this.at(across - w / 2, out - d / 2), this.at(across + w / 2, out - d / 2), this.at(across + w / 2, out + d / 2), this.at(across - w / 2, out + d / 2)]
    this.kit.fence(corners, height)
  }

  post(across: number, out: number, r: number) {
    this.kit.post(...this.at(across, out), r)
  }
}
