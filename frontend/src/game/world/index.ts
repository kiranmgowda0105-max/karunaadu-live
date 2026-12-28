import * as THREE from 'three'
import { Repeats } from '../kit/repeats.ts'
import { CARDS } from '../kit/cards.ts'
import type { Counter } from '../buildings/shopFront.ts'
import { ObstacleGrid } from '../collisions.ts'
import { SignSheet } from '../signs.ts'
import { Life } from '../culture/index.ts'
import type { Hangout } from '../street/dressRoads.ts'
import { standStill } from '../still.ts'
import { fillArea } from './area.ts'
import { groundOf } from './ground.ts'
import { CityKit, type Parked, type Section, type Shared } from './kit.ts'
import { DRY_ROAD, makeMaterials } from './materials.ts'
import { PATCHES, type Patch } from './patches.ts'
import { AREA_HALF, AREAS } from './plan.ts'

const CHUNK_REACH = 64 // Half the diagonal of one square
/** Start building an area when its edge is this close, and finish at once when it is very close. */
const START_WITHIN = 420
const MUST_WITHIN = 40

type AreaPart = { patch: Patch; x: number; z: number; work: Generator<void> | null; done: boolean }

/**
 * The city. The ground of all areas is there from the start. Buildings, trees and signs of an area
 * are built a little at a time while you come closer, so the game never stops to load.
 */
export class City {
  readonly group = new THREE.Group()
  readonly obstacles = new ObstacleGrid([])
  /** Where shopkeepers stand, and where people wait or drink tea. */
  readonly counters: Counter[] = []
  readonly hangouts: Hangout[] = []
  /** Scooters and bikes at the kerb that nobody has taken yet, by id. */
  readonly parked = new Map<string, Parked>()
  /** The ones that were taken before their area was built. */
  private readonly taken = new Set<string>()
  /** Called for every new square before it is seen, so its paint can be prepared early. */
  onNew: (part: THREE.Object3D) => void = () => {}
  private readonly shared: Shared
  private readonly signMaterial: THREE.MeshBasicMaterial
  private readonly sections: Section[] = []
  private readonly areas: AreaPart[]
  private readonly repeats: Repeats
  /** Flags in the wind, and people on balconies. */
  readonly life: Life

  constructor(high: boolean) {
    this.shared = { high, paints: makeMaterials(high), signs: new SignSheet(high ? 1 : 0.5) }
    this.signMaterial = this.shared.signs.material()
    this.repeats = new Repeats(high)
    this.life = new Life(high)
    this.repeats.onNew = (part) => this.onNew(part)
    // Landmarks have their own files, and those come when you are near.
    void this.repeats.load('kit', Object.keys(CARDS).filter((name) => CARDS[name].set !== 'landmark'))
    this.areas = PATCHES.map((patch) => {
      const { x, z } = AREAS.find((area) => area.id === patch.id)!
      return { patch, x, z, work: null, done: false }
    })
    for (const patch of PATCHES) this.group.add(groundOf(patch, this.shared.paints.materials).group)
    const field = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x7c8a56 }))
    field.position.set(350, -0.06, 700)
    this.group.add(field, this.repeats.group)
    standStill(this.group)
    this.group.add(this.life.group)
  }

  /** Someone took this parked vehicle, so its drawn copy disappears. */
  takeParked(id: string) {
    this.taken.add(id)
    this.parked.get(id)?.take()
    this.parked.delete(id)
  }

  /** Wet roads shine. 0 is dry and 1 is wet. */
  setWet(share: number) {
    const { road } = this.shared.paints.materials
    if (!(road instanceof THREE.MeshStandardMaterial)) return
    road.roughness = DRY_ROAD - share * 0.62
    road.envMapIntensity = 0.6 + share * 0.6
  }

  /** Builds what is needed around this place. budget is how many milliseconds it may take. */
  load(x: number, z: number, budget: number) {
    const near = this.areas
      .map((area) => ({ area, gap: Math.max(Math.abs(x - area.x), Math.abs(z - area.z)) - AREA_HALF }))
      .sort((a, b) => a.gap - b.gap)
      .slice(0, 2) // Only the area you are in and the next one.
      .filter(({ area, gap }) => !area.done && gap < START_WITHIN)
    const until = performance.now() + budget
    for (const { area, gap } of near) {
      area.work ??= this.build(area)
      while (gap < MUST_WITHIN || performance.now() < until) {
        if (area.work.next().done) {
          area.done = true
          break
        }
      }
      if (performance.now() >= until) return
    }
  }

  private *build({ patch, x, z }: AreaPart): Generator<void> {
    const kit = new CityKit(this.shared, Math.abs(Math.round(x * 7 + z * 13)) + 11)
    const { counters, hangouts } = yield* fillArea(kit, patch, (unit) => {
      this.repeats.add(unit)
      this.life.add(unit)
    })
    this.life.hang(kit.strings)
    yield
    for (const section of kit.build(this.signMaterial)) {
      section.group.visible = false
      standStill(section.group)
      this.group.add(section.group)
      this.sections.push(section)
      this.onNew(section.group)
      yield
    }
    yield* this.obstacles.add(kit.obstacles)
    this.signMaterial.map!.needsUpdate = true
    for (const each of kit.parked) {
      if (this.taken.has(each.id)) each.take()
      else this.parked.set(each.id, each)
    }
    this.counters.push(...counters)
    this.hangouts.push(...hangouts)
  }

  /** Only squares near the player are drawn, and small things only very near. The fog hides where they end. */
  showNear(x: number, z: number, distance: number, camera: THREE.PerspectiveCamera) {
    this.repeats.show(camera, x, z, distance)
    for (const { x: cx, z: cz, group, small } of this.sections) {
      const far = Math.hypot(cx - x, cz - z)
      group.visible = far < distance + CHUNK_REACH
      if (small) small.visible = far < distance * 0.32 + CHUNK_REACH
    }
  }
}
