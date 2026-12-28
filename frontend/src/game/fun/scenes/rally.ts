import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { boxAt } from '../../collisions.ts'
import { loadCloths } from '../../culture/cloths.ts'
import { manyOf, place } from '../../culture/reel.ts'
import type { Member } from '../../people/crowd.ts'
import { DANCE_BEAT, DRUM } from '../../people/moves.ts'
import type { Pose } from '../../person.ts'
import { laneOf, Trail, type Thing } from '../../route.ts'
import { makeSign } from '../../signs.ts'
import { partsIn, skinOf } from '../../vehicles/parts.ts'
import { EDGES, type Way } from '../../world/network.ts'
import { groundHeight } from '../../world/plan.ts'
import { Scene, type Player, type Spot } from './scene.ts'
import { nearWorship } from './wedding.ts'

// Kannada Rajyotsava, the birthday of Karnataka on 1 November: a decorated truck with the figure of Bhuvaneshwari,
// drums, dancers and yellow-red flags. It is a festival walk. No party, no leader and no politics.

/** Metres a second: a slow walk. */
const SPEED = 0.8
/** The first people walk this far in front of the middle of the truck. */
const FRONT = 14.6
/** From the middle of the truck to its axles, and the size of the wheels. */
const AXLES = { front: 2.55, back: 2.1, wheel: 0.43 }
/** Four steps for every hop of the dancers. 1 is the deep side of the drum and 2 the high side. */
const DOLLU = [1, 0, 2, 2, 1, 0, 2, 0, 1, 2, 2, 1, 2, 2, 1, 0]
const WIND = new THREE.Vector3(Math.cos(0.35), 0, -Math.sin(0.35))
const [YELLOW, RED] = ['#f9c21a', '#b81d28']

type Walker = { me: Member; ahead: number; right: number }
type Flag = { pole: () => { at: THREE.Vector3; to: THREE.Vector3 } | null; up: number; size: number; start: number }
type Drummer = { me: Member; drum: THREE.Object3D; sticks: THREE.Object3D[] }

export class Rally extends Scene {
  readonly kind = 'rally'
  readonly learn = 'rally-wish'
  private trail!: Trail
  private readonly walkers: Walker[] = []
  private readonly drummers: Drummer[] = []
  private readonly truck = new THREE.Group()
  private readonly wheels: THREE.Object3D[] = []
  private readonly banner = new THREE.Group()
  private readonly flags: Flag[] = []
  private readonly handPoles: { me: Member; pole: THREE.Object3D }[] = []
  private cloth: THREE.InstancedMesh | null = null
  private pace = SPEED
  private beat = 0
  private closed = false

  open(player: Player, suits: (at: { x: number; z: number }) => boolean) {
    const start = findRoad(player, suits)
    if (!start) return false
    // It never turns a corner, so it does not matter which street comes next.
    this.trail = new Trail(start.way, start.along)
    const { high } = this.parts
    const walk = (name: string, ahead: number, right: number, pose: Pose) => {
      const me = this.hire(name, this.spotOf(ahead, right), pose)
      this.walkers.push({ me, ahead, right })
      return me
    }
    for (const [i, name] of ['Deepa', 'Meghana'].entries()) walk(name, FRONT - 0.42, i ? 1.12 : -1.12, 'banner')
    for (const name of high ? ['Nikhil', 'Arjun'] : ['Arjun']) {
      const me = walk(name, 12.4, name === 'Arjun' ? -0.85 : 0.85, 'flag')
      this.flags.push({ pole: () => me.person.held.right, up: 0.6, size: 0.62, start: this.flags.length * 0.31 })
      this.handPoles.push({ me, pole: new THREE.Group() })
    }
    const drummers = [['Basavaraj', 10.6, -0.85], ['Shivu', 10.6, 0.85], ['Venkatesh', 8.8, -0.85], ['Ramaiah', 8.8, 0.85]] as const
    for (const [name, ahead, right] of high ? drummers : drummers.slice(0, 2)) this.drummers.push({ me: walk(name, ahead, right, 'drum'), drum: new THREE.Group(), sticks: [new THREE.Group(), new THREE.Group()] })
    if (high) {
      walk('Kavya', 6.9, -0.95, 'dance')
      walk('Chetan', 7.2, 0.05, 'cheer')
      walk('Rahul', 6.9, 1, 'dance')
    }
    this.group.add(this.truck, this.banner)
    this.hangBanner()
    void this.dress(high).catch((problem) => console.warn('The rally could not be dressed.', problem))
    this.move(0)
    return true
  }

  /** The things from Blender arrive a little later than the people. */
  private async dress(high: boolean) {
    const version = high ? 'near' : 'far'
    const [parts, { flag }, figure] = await Promise.all([partsIn('culture'), loadCloths(), loadFigure(high)])
    if (this.closed) return
    const piece = (name: string) => {
      const mesh = new THREE.Mesh(parts.get(`${name}:${version}`), skinOf(0xffffff))
      mesh.castShadow = mesh.receiveShadow = true
      return mesh
    }
    this.truck.add(piece('truck:body'), figure)
    for (const [x, z] of [[-0.93, -AXLES.front], [0.93, -AXLES.front], [-0.86, AXLES.back], [0.86, AXLES.back]]) {
      const [axle, wheel] = [new THREE.Group(), piece('truck:wheel')]
      axle.position.set(x, AXLES.wheel, z)
      if (x < 0) axle.rotation.y = Math.PI
      wheel.userData.way = x < 0 ? 1 : -1
      axle.add(wheel)
      this.wheels.push(wheel)
      this.truck.add(axle)
    }
    const board = (kannada: string, english: string, w: number, h: number, x: number, y: number, z: number, turn: number, paint = RED, ink = '#ffd98a') => {
      const sign = makeSign(kannada, english, w, h, paint, ink)
      sign.position.set(x, y, z)
      sign.rotation.y = turn
      this.truck.add(sign)
    }
    board('ಕನ್ನಡ ರಾಜ್ಯೋತ್ಸವ', 'Kannada Rajyotsava', 2.12, 0.68, 0, 3.05, -1.75, Math.PI)
    board('ಸಿರಿಗನ್ನಡಂ ಗೆಲ್ಗೆ', 'May rich Kannada win', 2.12, 0.68, 0, 3.05, -1.65, 0, YELLOW, RED)
    for (const side of [-1, 1]) board('ನಮ್ಮ ನುಡಿ, ನಮ್ಮ ಹೆಮ್ಮೆ', 'Our language, our pride', 2.5, 0.52, side * 1.168, 1.46, -0.45, side * Math.PI / 2)
    for (const { me, drum, sticks } of this.drummers) {
      drum.add(piece('drum:body'))
      const tall = me.character.look.height ?? 1
      drum.position.set(0, DRUM.high * tall, -DRUM.ahead * tall)
      me.person.root.add(drum)
      for (const stick of sticks) {
        stick.add(piece('drum:stick'))
        stick.scale.setScalar(0.8)
        this.group.add(stick)
      }
    }
    for (const { pole } of this.handPoles) {
      pole.add(piece('poles:hand'))
      this.group.add(pole)
    }
    // The flags on the truck fly from its four poles.
    for (const [x, y, z, size] of [[-1.07, 3.75, -1.45, 0.62], [1.07, 3.75, -1.45, 0.62], [-1.07, 4.3, 3.49, 0.85], [1.07, 4.3, 3.49, 0.85]]) {
      this.flags.push({ pole: () => ({ at: this.truck.localToWorld(new THREE.Vector3(x, y, z)), to: new THREE.Vector3(0, 1, 0) }), up: -size - 0.03, size, start: (x + z * 0.3) % 1 })
    }
    this.cloth = manyOf(flag.shape, flag.material, this.flags.length)
    this.group.add(this.cloth)
  }

  /** The cloth with the wish, between the two people in front. */
  private hangBanner() {
    for (const [turn, z] of [[Math.PI, -0.02], [0, 0.02]]) {
      const sign = makeSign('ರಾಜ್ಯೋತ್ಸವದ ಶುಭಾಶಯಗಳು', 'Happy Kannada Rajyotsava', 2.24, 0.62, YELLOW, RED)
      sign.position.set(0, 0.36, z)
      sign.rotation.y = turn
      this.banner.add(sign)
    }
    const wood = new THREE.MeshLambertMaterial({ color: 0xa9783f })
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.25, 8), wood)
      pole.position.set(side * 1.12, 0.1, 0)
      this.banner.add(pole)
    }
  }

  /** A place in the walk: metres in front of the truck, and to the right. */
  private spotOf(ahead: number, right: number): Spot {
    const { x, z, heading } = this.trail.at(ahead)
    return { x: x + Math.cos(heading) * right, z: z - Math.sin(heading) * right, heading }
  }

  protected *acts() {
    const leader = this.walkers[2].me
    const [girl, dancer] = [this.walkers[0].me, this.walkers.at(-1)!.me]
    yield 1.5
    while (true) {
      yield* this.say(leader, 'rally-jai', 'flag')
      this.parts.sound.cheer(this.loud * 0.8)
      yield 2.5
      yield* this.say(girl, 'rally-wish', 'banner')
      yield 3
      yield* this.say(leader, 'rally-siri', 'flag')
      this.parts.sound.cheer(this.loud * 0.8)
      yield 3
      yield* this.say(dancer, 'rally-dance', dancer.person.pose)
      yield 4
    }
  }

  private move(dt: number) {
    // At the end of the street the walk stops, and everybody goes on dancing there.
    const stop = this.trail.nextStop(FRONT)
    const wanted = !stop || stop.distance < 2.5 || this.inTheWay() ? 0 : SPEED
    this.pace += (wanted - this.pace) * Math.min(1, dt * 1.5)
    this.trail.move(this.pace * dt)
    const [nose, tail] = [this.trail.at(AXLES.front), this.trail.at(-AXLES.back)]
    const heading = Math.atan2(tail.x - nose.x, tail.z - nose.z)
    const share = AXLES.back / (AXLES.front + AXLES.back)
    const [x, z] = [tail.x + (nose.x - tail.x) * share, tail.z + (nose.z - tail.z) * share]
    this.truck.position.set(x, groundHeight(x, z), z)
    this.truck.rotation.y = heading
    for (const wheel of this.wheels) wheel.rotation.x += (wheel.userData.way * this.pace * dt) / AXLES.wheel
    this.props = [boxAt(x, z, 2.4, 7.2, heading, 0, 4.4)]
    for (const { me, ahead, right } of this.walkers) Object.assign(me.guide!, this.spotOf(ahead, right), { pace: SPEED * 1.5 })
    // People meet it in the middle.
    this.centre = this.spotOf(5.5, 0)
  }

  /** The truck waits for a player who stands in front of it. */
  private inTheWay() {
    const { x, z, heading } = this.trail.at(AXLES.front)
    const [dx, dz] = [this.player.x - x, this.player.z - z]
    const ahead = -dx * Math.sin(heading) - dz * Math.cos(heading)
    return ahead > 0 && ahead < 3 && Math.abs(dx * Math.cos(heading) - dz * Math.sin(heading)) < 1.7
  }

  protected animate(dt: number) {
    this.move(dt)
    this.group.updateMatrixWorld(true)
    this.carryBanner()
    for (const { me, pole } of this.handPoles) {
      const held = me.person.held.right
      pole.visible = held !== null && me.person.root.visible
      if (!held) continue
      pole.position.copy(held.at)
      pole.quaternion.setFromUnitVectors(UP, held.to)
    }
    for (const { me, sticks } of this.drummers) this.holdSticks(me, sticks)
    if (this.cloth) place(this.cloth, this.flags.flatMap(({ pole, up, size, start }) => {
      const held = pole()
      return held ? [{ matrix: flagMatrix(held.at, held.to, up, size), start }] : []
    }))
    this.play(dt)
  }

  /** The cloth is always between the two hands that carry it. */
  private carryBanner() {
    const [left, right] = [this.walkers[0], this.walkers[1]].map(({ me }) => me.person.held.right)
    this.banner.visible = Boolean(left && right)
    if (!left || !right) return
    const way = right.at.clone().sub(left.at)
    this.banner.position.copy(left.at).addScaledVector(way, 0.5)
    this.banner.rotation.set(0, Math.atan2(-way.z, way.x), Math.atan2(way.y, Math.hypot(way.x, way.z)), 'YXZ')
    this.banner.scale.x = Math.hypot(way.x, way.z) / 2.24
  }

  /** A stick in each hand. MOVES.drum makes them hit the skins. */
  private holdSticks(me: Member, sticks: THREE.Object3D[]) {
    for (const [i, side] of (['left', 'right'] as const).entries()) {
      const held = me.person.held[side]
      sticks[i].visible = held !== null && me.person.root.visible
      if (!held) continue
      // A bit of the stick looks out behind the hand.
      sticks[i].position.copy(held.at).addScaledVector(held.to, -0.07)
      sticks[i].quaternion.setFromUnitVectors(AHEAD, held.to)
    }
  }

  /** The drums. They keep the time of the dancers, see MOVES.drum. */
  private play(dt: number) {
    const before = Math.floor(this.beat)
    this.beat += (dt * 4 * DANCE_BEAT) / Math.PI
    const now = Math.floor(this.beat)
    const { loud } = this
    const hit = DOLLU[now % DOLLU.length]
    if (now === before || !hit || loud < 0.02) return
    this.parts.sound.drum(hit === 1, loud)
    if (hit === 1) this.parts.sound.drum(false, loud * 0.4)
  }

  /** Traffic goes around all of this, like around a parked bus. */
  things(): Thing[] {
    const rows = [...new Set(this.walkers.map(({ ahead }) => ahead))].map((ahead) => this.spotOf(ahead, 0))
    const body = [-2.7, -0.9, 0.9, 2.7].map((ahead) => this.spotOf(ahead, 0))
    return [...rows, ...body].map(({ x, z }) => ({ x, z, r: 1.3 }))
  }

  close() {
    this.closed = true
    this.cloth?.dispose()
    for (const { drum } of this.drummers) drum.removeFromParent()
    for (const part of [...this.truck.children, ...this.banner.children]) {
      if (part instanceof THREE.Mesh && part.material instanceof THREE.MeshBasicMaterial) {
        part.material.map?.dispose()
        part.material.dispose()
      }
    }
    super.close()
  }
}

const UP = new THREE.Vector3(0, 1, 0)
const AHEAD = new THREE.Vector3(0, 0, -1)

/** The cloth hangs from its pole and blows to the side that the wind goes. */
function flagMatrix(at: THREE.Vector3, to: THREE.Vector3, up: number, size: number) {
  const across = WIND.clone().addScaledVector(to, -WIND.dot(to)).normalize()
  return new THREE.Matrix4().makeBasis(across, to, across.clone().cross(to)).scale(new THREE.Vector3(size, size, size)).setPosition(at.clone().addScaledVector(to, up))
}

/** A wide straight street that is long enough, best one where the walk comes towards the player. */
function findRoad(player: Player, suits: (at: { x: number; z: number }) => boolean) {
  let best: { way: Way; along: number; score: number } | null = null
  for (const edge of EDGES) {
    if (edge.half < 3.6 || edge.length < 65) continue
    const [mx, mz] = edge.points[Math.floor(edge.points.length / 2)]
    if (Math.hypot(mx - player.x, mz - player.z) > edge.length + 90) continue
    for (const forward of edge.oneway ? [true] : [true, false]) {
      const lane = laneOf({ edge, forward })
      for (let along = 5; along + FRONT + 24 < lane.length; along += 6) {
        const at = lane[along + 8]
        if (!suits(at) || nearWorship(at)) continue
        const [dx, dz] = [player.x - at.x, player.z - at.z]
        const far = Math.hypot(dx, dz)
        const towards = (dx * -Math.sin(at.heading) + dz * -Math.cos(at.heading)) / far
        const seen = (dx * Math.sin(player.heading) + dz * Math.cos(player.heading)) / far
        const score = Math.abs(far - 46) - towards * 14 - seen * 16 - Math.min(edge.half, 7) * 2
        if (!best || score < best.score) best = { way: { edge, forward }, along, score }
      }
    }
  }
  return best
}

let figures: Promise<THREE.Group> | null = null

/** Our own statue of Bhuvaneshwari, who stands for Karnataka, in gold. */
async function loadFigure(high: boolean) {
  figures ??= new GLTFLoader().loadAsync('/models/Bhuvaneshwari.glb').then(({ scene }) => scene)
  const from = (await figures).getObjectByName(high ? 'near' : 'far') as THREE.Mesh
  const mesh = new THREE.Mesh(from.geometry, GOLD)
  from.geometry.userData.shared = true
  from.updateWorldMatrix(true, false)
  from.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale)
  mesh.castShadow = mesh.receiveShadow = true
  const figure = new THREE.Group().add(mesh)
  const box = new THREE.Box3().setFromObject(figure)
  const size = 1.95 / (box.max.y - box.min.y)
  figure.scale.setScalar(size)
  figure.position.set(0, 1.36 - box.min.y * size, 2.1)
  figure.rotation.y = Math.PI
  return figure
}
const GOLD = new THREE.MeshStandardMaterial({ color: new THREE.Color(1.55, 0.86, 0.14), emissive: 0x3a1f02, vertexColors: true, metalness: 0.35, roughness: 0.36 })
GOLD.userData.shared = true
