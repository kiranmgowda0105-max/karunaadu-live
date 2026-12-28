import * as THREE from 'three'
import type { CityGame } from '../cityGame.ts'
import { loadLines, voiceOf, type Line } from '../fun/lines.ts'
import type { SceneKind } from '../fun/scenes/scene.ts'
import type { Member } from '../people/crowd.ts'
import { PEOPLE } from '../people/looks.ts'
import { groundHeight } from '../world/plan.ts'
import { wearBackpack } from './backpack.ts'
import { CITY, LOST, LOST_LINES, LOST_SECONDS, TITLE, type Glide } from './shots.ts'

export type Shot = 'lost' | 'city' | 'title' | SceneKind
/** What the page draws over the picture: black from 0 to 1, and the title. */
export type Curtain = (black: number, title: boolean) => void
type Said = { who: Member; line: Line; left: number }

const FADE = 0.45
const NEWCOMER = 2 // The blue shirt.
const smooth = (t: number) => t * t * (3 - 2 * t)

/** Runs the shots of ?film=1. Every shot starts from its first moment each time its key is pressed. */
export class Director {
  /** Words above people's heads in shot 1. Only in Kannada, because he understands none of it. */
  said: Said[] = []
  shot: Shot | null = null
  private t = 0
  private glide: Glide | null = null
  private cast: Member[] = []
  private lines: Record<string, Line> = {}
  private next = 0
  private untilNext = 0
  private orbit = { x: 0, y: 0, z: 0, far: 9, angle: 0 }
  private backpack: THREE.Object3D | null = null
  private readonly game: CityGame
  private readonly curtain: Curtain

  /** Shots 1 to 3 have no words from people who only pass by. */
  get silent() {
    return !this.shot || ['lost', 'city', 'title'].includes(this.shot)
  }

  constructor(game: CityGame, curtain: Curtain) {
    this.game = game
    this.curtain = curtain
    game.setLook(NEWCOMER)
    game.scenes.automatic = game.events.automatic = false
    void loadLines().then((book) => (this.lines = book?.lines ?? {}))
  }

  /** Visits every place once behind the curtain, so that nothing has to load during a shot. */
  async prepare(tell: (done: number, of: number) => void) {
    const places = [...CITY, TITLE].map(({ from }) => ({ x: from[0], z: from[2], heading: 0 })).concat(LOST)
    this.curtain(1, false)
    for (const [i, place] of places.entries()) {
      tell(i, places.length)
      this.game.teleport(place)
      await new Promise((done) => setTimeout(done, 1400))
    }
    tell(places.length, places.length)
    this.stop()
  }

  start(shot: Shot) {
    this.stop()
    this.shot = shot
    this.t = 0
    if (shot === 'lost') this.startLost()
    else if (shot === 'title') this.fly(TITLE)
    else if (shot === 'city') this.fly(CITY[0])
    else if (!this.startScene(shot)) this.stop()
  }

  stop() {
    const { crowd, person } = this.game.stage
    this.shot = this.glide = null
    this.said = []
    this.game.voices.stop()
    this.game.scenes.clear()
    for (const me of this.cast) crowd.removeActor(me)
    this.cast = []
    person.pose = 'rest'
    this.backpack?.removeFromParent()
    this.backpack = null
    this.curtain(1, false)
  }

  /** Called once for each picture, before anything else moves. */
  update(dt: number) {
    const { shot } = this
    if (!shot) return
    this.t += dt
    if (this.silent && this.game.voices.now) this.game.voices.stop()
    if (shot === 'city') this.playCity()
    else if (shot === 'title') this.curtain(Math.max(0, 1 - this.t / 1.2), this.t > 1.2)
    else if (shot === 'lost') {
      // The bag is fitted to his body, so he must be standing there first. The picture is still dark then.
      if (!this.backpack && this.t > 0.3) this.backpack = wearBackpack(this.game.stage.person.root)
      this.talkAround(dt)
      const end = LOST_SECONDS
      this.curtain(Math.max(1 - this.t / FADE, (this.t - end) / FADE, 0), false)
    } else this.curtain(Math.max(0, 1 - this.t / FADE), false)
  }

  /** Puts the camera where the shot wants it. */
  aim(camera: THREE.PerspectiveCamera) {
    this.game.stage.person.root.visible = this.shot === 'lost'
    if (!this.shot) return
    let wide = 48
    const { glide, orbit } = this
    if (glide) {
      wide = glide.wide ?? 50
      const start = this.shot === 'city' ? CITY.slice(0, CITY.indexOf(glide)).reduce((sum, { seconds }) => sum + seconds, 0) : 0
      // An even speed looks calm. The title never stops, it only becomes slower.
      const share = (this.t - start) / glide.seconds
      const at = this.shot === 'title' ? 1.6 * (1 - Math.exp(-share / 1.6)) : share
      const point = (a: number[], b: number[]) => new THREE.Vector3(...a.map((v, i) => v + (b[i] - v) * at) as [number, number, number])
      camera.position.copy(point(glide.from, glide.to))
      camera.lookAt(point(glide.lookFrom, glide.lookTo))
    } else if (this.shot === 'lost') {
      // From behind him and far away, around to his face.
      const share = smooth(Math.min(1, this.t / (LOST_SECONDS - 2)))
      const angle = LOST.heading + 0.5 + share * 2.3
      const far = 6.6 - share * 4.1
      camera.position.set(LOST.x + Math.sin(angle) * far, orbit.y + 2.5 - share * 0.75, LOST.z + Math.cos(angle) * far)
      camera.lookAt(LOST.x, orbit.y + 1.25 + share * 0.27, LOST.z)
      wide = 50 - share * 8
    } else {
      const angle = orbit.angle + Math.sin(this.t * 0.12) * 0.55
      camera.position.set(orbit.x + Math.sin(angle) * orbit.far, orbit.y + 2.7, orbit.z + Math.cos(angle) * orbit.far)
      camera.lookAt(orbit.x, orbit.y + 1.2, orbit.z)
    }
    if (camera.fov === wide) return
    camera.fov = wide
    camera.updateProjectionMatrix()
  }

  // --- 1. Lost at Majestic

  private startLost() {
    const { crowd, person } = this.game.stage
    this.game.teleport(LOST)
    this.orbit.y = groundHeight(LOST.x, LOST.z)
    person.again('confused')
    this.next = 0
    this.untilNext = 0.8
    // Three small groups, and two people who pass close by.
    const at = (angle: number, far: number) => ({ x: LOST.x - Math.sin(LOST.heading + angle) * far, z: LOST.z - Math.cos(LOST.heading + angle) * far })
    const names = ['Manjunath', 'Kamalamma', 'Suresh', 'Kavya', 'Nikhil', 'Savitri', 'Basavaraj', 'Priya', 'Arjun']
    names.forEach((name, i) => {
      const group = Math.floor(i / 3)
      const middle = at([0.75, -0.95, 2.6][group], [3.9, 3.7, 3.6][group])
      const turn = i * 2.094 + group
      const spot = { x: middle.x + Math.sin(turn) * 0.72, z: middle.z + Math.cos(turn) * 0.72 }
      this.cast.push(crowd.hire(PEOPLE.find((each) => each.name === name)!, { ...spot, heading: turn, pace: 1.2, pose: i % 3 ? 'listen' : 'talk', onRoad: false }))
    })
  }

  /** Someone new speaks before the others have finished. That is how it feels when you know no word. */
  private talkAround(dt: number) {
    for (const each of this.said) each.left -= dt
    for (const { who } of this.said.filter(({ left }) => left <= 0)) who.person.pose = 'listen'
    this.said = this.said.filter(({ left }) => left > 0)
    this.untilNext -= dt
    if (this.untilNext > 0 || this.t > LOST_SECONDS - 1.5) return
    const line = this.lines[LOST_LINES[this.next % LOST_LINES.length]]
    // One after the other from different groups.
    const who = this.cast[(this.next * 4) % this.cast.length]
    this.next++
    this.untilNext = Math.max(0.75, 1.7 - this.t * 0.08)
    if (!line || this.said.some((each) => each.who === who)) return
    who.person.pose = 'talk'
    this.said.push({ who, line, left: 3 })
    this.game.sound.speakOver(voiceOf(line.id), 0.75, Math.sin(this.next * 2.1) * 0.7)
  }

  // --- 2 and 3. Over the city

  private fly(glide: Glide) {
    this.glide = glide
    const [x, , z] = [glide.from[0], 0, glide.from[2]]
    const heading = Math.atan2(x - glide.lookFrom[0], z - glide.lookFrom[2])
    // The crowd and the traffic live around this point, so it lies in front of the camera.
    this.game.teleport({ x: x - Math.sin(heading) * 25, z: z - Math.cos(heading) * 25, heading })
  }

  private playCity() {
    let start = 0
    for (const glide of CITY) {
      const end = start + glide.seconds
      if (this.t < end) {
        if (glide !== this.glide) this.fly(glide)
        const black = Math.max(1 - (this.t - start) / (FADE * 0.6), 1 - (end - this.t) / (FADE * 0.6), 0)
        return this.curtain(black, false)
      }
      start = end
    }
    this.stop()
  }

  // --- 4 to 8. The street scenes

  private startScene(kind: SceneKind) {
    const area = ({ cricket: 'centre', wedding: 'centre', fight: 'indiranagar', tea: 'mgroad', cow: 'koramangala', rally: 'centre' } as const)[kind]
    this.game.jumpTo(area)
    const { place, scenes } = this.game
    let scene = null
    for (let i = 0; i < 25 && !scene; i++) scene = scenes.start(kind, place)
    if (!scene) return false
    const { x, z, heading } = scene.centre
    // From the open side. Scenes at the kerb look at the road, so there the camera stands on the footpath.
    this.orbit = { x, z, y: groundHeight(x, z), far: { cricket: 11, wedding: 9.5, fight: 6, tea: 6, cow: 6.5, rally: 15 }[kind], angle: heading + (kind === 'wedding' || kind === 'tea' ? Math.PI : 0) }
    this.game.stage.walker.x = x + Math.sin(this.orbit.angle) * this.orbit.far
    this.game.stage.walker.z = z + Math.cos(this.orbit.angle) * this.orbit.far
    return true
  }
}
