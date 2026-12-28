import * as THREE from 'three'
import type { Unit } from '../kit/cards.ts'
import { Flags, type Bunting } from './flags.ts'
import { clock } from './reel.ts'
import { Residents } from './residents.ts'

/** What makes the buildings look lived in: Kannada flags in the wind, and people on balconies and roofs. */
export class Life {
  readonly group = new THREE.Group()
  private readonly flags: Flags
  private readonly residents: Residents
  private wait = 0

  constructor(high: boolean) {
    this.flags = new Flags(high)
    this.residents = new Residents(high)
    this.group.add(this.flags.group, this.residents.group)
  }

  /** Every building and flagpole of the city goes through here once. */
  add(unit: Unit) {
    this.flags.add(unit)
    this.residents.add(unit)
  }

  hang(strings: Bunting[]) {
    for (const string of strings) this.flags.hang(string)
  }

  update(dt: number, x: number, z: number, view: number) {
    clock.value = (clock.value + dt) % 3600
    this.wait -= dt
    if (this.wait > 0) return
    this.wait = 0.4
    this.flags.show(x, z, view)
    this.residents.show(x, z)
  }

  stop() {
    this.residents.stop()
  }
}
