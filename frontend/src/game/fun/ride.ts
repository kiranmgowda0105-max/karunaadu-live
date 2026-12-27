import * as THREE from 'three'
import { overlap, type ObstacleGrid } from '../collisions.ts'
import type { Crowd, Member } from '../people/crowd.ts'
import { onFootpath } from '../people/footpaths.ts'
import { lengthOf, routeLine } from '../route.ts'
import type { Sound } from '../sound.ts'
import { nearestRoad, roadGap, type Point } from '../world/network.ts'
import { areaAt, AREAS, type AreaId } from '../world/plan.ts'

export type RideStage = 'waiting' | 'close' | 'asking' | 'going' | 'done'
/** What the page shows. to stays hidden from the map until the player has chosen. */
export type RideStatus = { stage: RideStage; to: AreaId; name: string; metres: number }
type Player = { x: number; z: number; heading: number; speed: number }

const CLOSE = 7.5
const STOPPED = 1.5

/** One passenger at a time for the auto. They say where to go in Kannada, and the player finds it on the map. */
export class Ride {
  /** The bright ring at the place to go. */
  readonly beacon = new THREE.Group()
  stage: RideStage | null = null
  person: Member | null = null
  route: Point[] = []
  private to: AreaId = 'centre'
  private wait = 10
  private rethink = 0
  private readonly crowd: Crowd
  private readonly solid: ObstacleGrid
  private readonly sound: Sound

  constructor(crowd: Crowd, solid: ObstacleGrid, sound: Sound) {
    this.crowd = crowd
    this.solid = solid
    this.sound = sound
    const gold = new THREE.MeshBasicMaterial({ color: 0xffc83d, transparent: true, opacity: 0.85 })
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4, 0.16, 8, 40).rotateX(Math.PI / 2), gold)
    const light = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 3.6, 26, 28, 1, true).translate(0, 13, 0),
      new THREE.MeshBasicMaterial({ color: 0xffc83d, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
    )
    ring.position.y = 0.3
    this.beacon.add(ring, light)
    this.beacon.visible = false
  }

  get status(): RideStatus | null {
    if (!this.stage || !this.person) return null
    // Rounded, so the page is not drawn again for every metre.
    return { stage: this.stage, to: this.to, name: this.person.character.name, metres: Math.round(lengthOf(this.route) / 20) * 20 }
  }

  /** The passenger is sitting in the auto. */
  get inside() {
    return this.stage === 'asking' || this.stage === 'going'
  }

  update(dt: number, player: Player, inAuto: boolean, talking: boolean) {
    if (!inAuto && this.stage && this.stage !== 'done') return this.cancel()
    this.wait -= dt
    if (!this.stage) {
      if (inAuto && !talking && this.wait <= 0 && !this.findPassenger(player)) this.wait = 3
      return
    }
    const me = this.person!
    if (this.stage === 'done') {
      if (this.wait <= 0) this.cancel()
    } else if (this.stage === 'waiting' || this.stage === 'close') {
      const far = Math.hypot(me.x - player.x, me.z - player.z)
      if (far > 130) this.cancel()
      else this.stage = far < CLOSE && Math.abs(player.speed) < STOPPED ? 'close' : 'waiting'
    } else {
      // The passenger moves with the auto, but is drawn as part of it.
      Object.assign(me, { x: player.x, z: player.z })
      Object.assign(me.guide!, { x: player.x, z: player.z })
      if (this.stage === 'going') this.guide(dt, player)
    }
  }

  pickUp() {
    if (this.stage !== 'close') return false
    this.stage = 'asking'
    this.person!.hidden = true
    this.person!.person.root.visible = false
    return true
  }

  /** The player presses a place on the map. */
  choose(id: AreaId) {
    if (this.stage !== 'asking') return false
    if (id !== this.to) return false
    this.stage = 'going'
    this.rethink = 0
    const { arrive } = AREAS.find((area) => area.id === id)!
    this.beacon.position.set(arrive.x, 0, arrive.z)
    this.beacon.visible = true
    return true
  }

  cancel() {
    if (this.person) {
      this.person.hidden = false
      this.crowd.release(this.person)
      if (this.inside) this.person.hidden = true
    }
    this.person = null
    this.stage = null
    this.route = []
    this.beacon.visible = false
    this.wait = 25
  }

  private guide(dt: number, player: Player) {
    const { arrive } = AREAS.find((area) => area.id === this.to)!
    this.beacon.children[0].scale.setScalar(1 + Math.sin(performance.now() / 300) * 0.06)
    this.rethink -= dt
    if (this.rethink <= 0) {
      this.rethink = 1.5
      this.route = routeLine(player, arrive)
    }
    if (Math.hypot(arrive.x - player.x, arrive.z - player.z) > 15 || Math.abs(player.speed) > STOPPED) return
    const spot = this.kerbSpot(player.x, player.z, player.heading)
    this.stage = 'done'
    this.wait = 9
    this.route = []
    this.beacon.visible = false
    this.sound.bell()
    if (spot) this.crowd.send(this.person!, { ...spot, pace: 1, pose: 'wave', onRoad: false })
  }

  private findPassenger(player: Player) {
    const { x, z, heading } = player
    for (const ahead of [45, 55, 36, 65, 28]) {
      const spot = this.kerbSpot(x - Math.sin(heading) * ahead, z - Math.cos(heading) * ahead, heading)
      if (!spot) continue
      const person = this.crowd.borrow(1)?.[0]
      if (!person) return false
      // Mostly to somewhere close, so a trip takes a few minutes.
      const here = areaAt(x, z)
      const places = AREAS.filter((area) => area !== here).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))
      this.to = places[Math.floor(Math.random() * 3)].id
      this.crowd.send(person, { ...spot, pace: 1, pose: 'wave', onRoad: false })
      this.person = person
      this.stage = 'waiting'
      return true
    }
    return false
  }

  /** A free place at the edge of the left footpath, looking at the road. */
  private kerbSpot(x: number, z: number, heading: number) {
    const road = nearestRoad(x, z)
    if (!road || road.gap > 3) return null
    const same = -Math.sin(heading) * road.dx - Math.cos(heading) * road.dz > 0
    for (const shift of [0, 2, -2, 4, -4]) {
      const at = onFootpath({ edge: road.edge, side: same ? 1 : -1, forward: true }, road.along + shift, 0.6)
      if (roadGap(at.x, at.z) < 0.35 || this.solid.near(at.x, at.z).some((o) => overlap(at.x, at.z, 0.35, o))) continue
      return { x: at.x, z: at.z, heading: Math.atan2(at.x - road.x, at.z - road.z) }
    }
    return null
  }
}
