import * as THREE from 'three'
import { floorBelow, inTheWay, overlap, PERSON, standingHeight, type Obstacle, type ObstacleGrid } from './collisions.ts'
import { bodyOf, drive, VEHICLES, type DriveInput, type VehicleKind } from './driving.ts'
import { text } from '../text/text.ts'
import { phraseOf } from './fun/lines.ts'
import { GLASS, GLOW, PAINT } from './modelBuilder.ts'
import { FollowCamera, type View } from './followCamera.ts'
import type { Local, Phrase } from './fun/aiTalk.ts'
import { MissionStage, type MissionInfo, type MissionStatus } from './fun/mission.ts'
import { Ride, type RideStatus } from './fun/ride.ts'
import { Scenes, type SceneStatus } from './fun/scenes/index.ts'
import { StreetEvents, type EventKind } from './fun/streetEvents.ts'
import { StreetVoices } from './fun/streetVoices.ts'
import { claimOf, Garage, placeToStepOut, waitingVehicles, type Claim } from './garage.ts'
import { Animals } from './people/animals.ts'
import { Crowd, type Member } from './people/crowd.ts'
import { PLAYER_LOOKS } from './people/looks.ts'
import { setPictureShare } from './people/models.ts'
import { Person } from './person.ts'
import { round, tidyAngle, type PlayerState } from './playerState.ts'
import { QUALITY, type Quality, type QualitySettings } from './quality.ts'
import type { Thing } from './route.ts'
import { Sound } from './sound.ts'
import { Takeover } from './takeover.ts'
import { Traffic } from './traffic.ts'
import { SignalPosts } from './street/signalPosts.ts'
import type { Vehicle } from './vehicles/index.ts'
import { seatedPerson, setRider } from './vehicles/model.ts'
import { setVehicleDetail } from './vehicles/parts.ts'
import { BODY_RADIUS, RUN_SPEED, walk, type Walker } from './walking.ts'
import { City } from './world/index.ts'
import { nearestRoad, type OnRoad } from './world/network.ts'
import { ShapesView } from './world/shapesView.ts'
import { AREAS, areaAt, FOOTPATH, groundHeight, KERB, stopOnRoad, type AreaId, type Place } from './world/plan.ts'
import type { SharedVehicle } from '../live/messages.ts'
import type { Roster } from '../live/roster.ts'
import type { Director } from './film/director.ts'
import { OtherPlayers } from '../live/otherPlayers.ts'
import { Overhead, type Guest } from '../live/overhead.ts'
import { FOG_COLOR, makeBackdrop, SUN_DIRECTION } from './world/sky.ts'

const STEP = 1 / 60
const CAMERA = { climb: 0.3, tall: 0.3, feet: 0.2 }
type Spot = Place & { y: number }
const SUNLIGHT = 4
const EXPOSURE = 0.82
/** The main road towards the landmark. The game starts on the footpath next to it. */
const START: Place = AREAS[0].arrive
const VIEWS: Record<VehicleKind, View> = {
  auto: { back: 6.4, up: 3, lookUp: 1.3 },
  scooter: { back: 5.2, up: 2.5, lookUp: 1.2 },
  bike: { back: 5.4, up: 2.4, lookUp: 1.2 },
  cycle: { back: 4.8, up: 2.4, lookUp: 1.3 },
  car: { back: 6.8, up: 2.9, lookUp: 1.1 },
  van: { back: 7.6, up: 3.4, lookUp: 1.5 },
  bus: { back: 13.5, up: 6, lookUp: 2.4 },
}

const WALK_VIEW: View = { back: 3.8, up: 2.1, lookUp: 1.45 }
const GET_OUT_SPEED = 1.5
const LEARN_DISTANCE = 3.2
const jobOf = (me: Member) => (me.trade === 'pg' ? 'PG owner' : JOBS[me.character.role])
const JOBS: Record<Member['character']['role'], string> = {
  boy: 'student', girl: 'student', uncle: 'neighbour', aunty: 'neighbour', student: 'student', office: 'office worker', elder: 'elder', shop: 'shopkeeper',
}
/** What people like to talk about first. Shopkeepers talk about their shop. */
const TOPICS: Partial<Record<Member['character']['role'], string>> = { student: 'college', office: 'office', uncle: 'room', elder: 'way' }
const DRY = new THREE.Color(FOG_COLOR)
const WET = new THREE.Color(0x8f969c)

export type Control = 'go' | 'back' | 'left' | 'right' | 'stop' | 'run' | 'look-left' | 'look-right'
type Controls = DriveInput & { run: boolean; fast: boolean }
/** Everything needed to carry on from the same spot after changing the quality. */
export type Saved = { driving: string | null; walker: Walker; vehicles: Claim[] }
/** What the page needs to know to show the right buttons. */
export type Status = { mode: 'driving' | 'walking'; vehicle: VehicleKind; canSwitch: boolean; area: AreaId; near: string | null; lesson: Local | null; ride: RideStatus | null; event: EventKind | null; scene: SceneStatus | null; mission: MissionStatus | null }

/** How the game tells the page something. */
export type Page = {
  onSpeed: (kmh: number) => void
  onStatus: (status: Status) => void
  onAsk: (id: string) => void
  /** The player tapped what someone said. */
  onPhrase: (phrase: Phrase) => void
  /** Even the lightest city is too slow here, or the graphics stopped working. */
  onTrouble: (trouble: 'slow' | 'broken') => void
  /** Asks the server for a vehicle. */
  onTake: (claim: Claim) => Promise<boolean>
  onPark: (claim: Claim) => void
}

/** An even 30 pictures a second looks smoother than anything that jumps between 60 and 25. */
const STEADY_GAP = 26

/** Runs the 3D world: moves the player, draws everything and follows with the camera. */
export class CityGame {
  private readonly input: Controls = { throttle: 0, steer: 0, handbrake: false, run: false, fast: false }

  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly follow = new FollowCamera()
  private readonly sun = new THREE.DirectionalLight(0xfff0d6, SUNLIGHT)
  readonly sound = new Sound()
  private readonly quality: QualitySettings
  private readonly city: City
  private readonly traffic: Traffic
  readonly crowd: Crowd
  private readonly animals: Animals
  readonly events: StreetEvents
  readonly scenes: Scenes
  readonly ride: Ride
  readonly mission: MissionStage
  private missionLine: Phrase | null = null
  readonly voices: StreetVoices
  private readonly signals = new SignalPosts()
  /** Sits in the back of the auto during a trip. */
  private readonly passenger = seatedPerson(0.62, 0.8, { model: 'Saree_1', female: true }, { reach: false, feet: [[-0.1, -0.24, -0.5], [0.1, -0.24, -0.5]] })
  private lesson: Local | null = null
  private lessonLine: Phrase | null = null
  private readonly backdrop = makeBackdrop(() => this.reflectSky())
  private readonly roster: Roster
  private readonly others: OtherPlayers
  private readonly overhead: Overhead
  private readonly obstacles: ObstacleGrid
  private height = 0
  private readonly container: HTMLElement
  private readonly page: Page
  private lastStatus = ''
  private readonly resizeWatcher: ResizeObserver
  private readonly garage: Garage
  private readonly takeover: Takeover
  /** The vehicle being driven, or null when walking. */
  private vehicle: Vehicle | null = null
  private lastKind: VehicleKind = 'auto'
  private person = new Person()
  private character = 0
  private readonly walker: Walker = { x: 0, y: 0, z: 0, heading: 0, speed: 0, fall: 0 }
  /** Where the player was one step ago, to draw smoothly between steps. */
  private before: Spot = { ...START, y: 0 }
  private lastTime = 0
  private talking = false
  private sharpness: number
  private slowness = 0
  /** How many times the game has made itself lighter. */
  private relief = 0
  private shadowEvery: number
  private pictures = 0
  private unusedTime = 0
  /** Milliseconds between pictures, at least. A 120 Hz screen gets 60, which saves a lot of battery. */
  private gap = 10

  constructor(container: HTMLElement, quality: Quality, saved: Saved | null, roster: Roster, page: Page) {
    this.page = page
    setPictureShare(quality === 'high' ? 1 : 0.5)
    setVehicleDetail(quality === 'high')
    this.roster = roster
    this.others = new OtherPlayers(roster)
    this.overhead = new Overhead(roster, (id) => this.pressTag(id, page.onAsk), page.onPhrase)
    this.quality = QUALITY[quality]
    this.city = new City(quality === 'high')
    this.traffic = new Traffic(this.quality.traffic)
    this.crowd = new Crowd(this.quality.people, this.city.counters, this.city.hangouts, this.floorAt)
    this.animals = new Animals(this.quality.dogs, this.quality.cows)
    this.events = new StreetEvents(this.sound, quality === 'high')
    this.voices = new StreetVoices(this.crowd, this.sound)
    this.ride = new Ride(this.crowd, this.city.obstacles, this.sound)
    this.mission = new MissionStage(this.crowd, this.city)
    this.garage = new Garage(saved?.vehicles ?? waitingVehicles())
    this.scenes = new Scenes({
      crowd: this.crowd, voices: this.voices, sound: this.sound, animals: this.animals, garage: this.garage,
      solid: this.city.obstacles, hangouts: this.city.hangouts, high: quality === 'high',
    })
    this.takeover = new Takeover({
      traffic: this.traffic, garage: this.garage, crowd: this.crowd, voices: this.voices, city: this.city,
      solidsNear: (x, z, except) => this.solidsNear(x, z, except), ask: page.onTake, giveBack: page.onPark,
    })
    this.container = container
    this.renderer = new THREE.WebGLRenderer({ antialias: quality === 'high', powerPreference: 'high-performance' })
    this.renderer.domElement.addEventListener('webglcontextlost', () => {
      if (!this.closed) page.onTrouble('broken')
    })
    this.sharpness = Math.min(devicePixelRatio, this.quality.pixelRatio)
    this.renderer.setPixelRatio(this.sharpness)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.autoUpdate = false
    this.shadowEvery = this.quality.shadowEvery
    this.city.onNew = (part) => void this.renderer.compileAsync(part, this.follow.camera, this.scene)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = EXPOSURE
    container.append(this.renderer.domElement)
    container.after(this.overhead.root)

    this.scene.fog = new THREE.Fog(FOG_COLOR, this.quality.view * 0.2, this.quality.view)
    this.addLight()
    this.scene.add(this.backdrop.group, this.city.group, this.traffic.group, this.crowd.group, this.animals.group, this.others.group, this.signals.group, this.events.group, this.scenes.group, this.garage.group, this.ride.beacon, this.mission.group)
    this.obstacles = this.city.obstacles
    this.follow.snap(START.heading)
    if (saved) this.restore(saved)
    else {
      this.city.load(START.x, START.z, 0)
      Object.assign(this.walker, this.footpathBy(START))
      this.before = this.spot
    }
    this.city.load(this.place.x, this.place.z, 0)
    this.scene.add(this.person.root)
    this.showRiders()

    this.resizeWatcher = new ResizeObserver(() => this.resize())
    this.resizeWatcher.observe(container)
    this.resize()
    void this.begin()
    // Lets us test from the browser console. Not included in the published game.
    if (import.meta.env.DEV) Object.assign(window, { cityGame: this })
  }

  /** The graphics driver first prepares everything in the background. Drawing at once would freeze the page for seconds. */
  private async begin() {
    const ready = this.renderer.compileAsync(this.scene, this.follow.camera).catch(() => {})
    await Promise.race([ready, new Promise((done) => setTimeout(done, 12_000))])
    if (this.closed) return
    this.renderer.setAnimationLoop((time) => {
      if (time - this.lastTime >= this.gap) this.frame(time)
    })
  }

  /** Only in recording mode: decides what the camera sees. */
  film: Director | null = null

  /** The parts that recording mode moves by itself. */
  get stage() {
    const { crowd, person, walker } = this
    return { crowd, person, walker }
  }

  private get mode(): Status['mode'] {
    return this.vehicle ? 'driving' : 'walking'
  }

  /** The F key: get out if driving, or get into the closest vehicle. */
  switchMode() {
    if (this.scenes.batting) return this.leaveBat()
    if (this.vehicle) this.getOut()
    else this.takeover.start(this.walker.x, this.walker.z)
  }

  // --- Gully cricket

  /** The B key: bat, or stop batting. */
  toggleBat() {
    const { cricket, batting } = this.scenes
    if (batting) return this.leaveBat()
    if (!cricket?.canBat || this.vehicle || this.talking) return
    this.endLesson()
    const { x, z, heading } = cricket.startBatting()
    Object.assign(this.walker, { x, z, y: this.floorAt(x, z, 0.2), heading, speed: 0, fall: 0 })
    this.before = this.spot
    this.follow.snap(heading)
    this.person.pose = 'bat'
  }

  /** Space, or the big button: hit the ball. */
  swing() {
    if (this.scenes.batting) this.scenes.cricket!.swing()
  }

  private leaveBat() {
    if (this.scenes.batting) this.scenes.cricket!.stopBatting()
    this.person.pose = 'rest'
  }

  private getIn(vehicle: Vehicle) {
    this.vehicle = vehicle
    this.lastKind = vehicle.kind
    this.endLesson()
    setRider(vehicle.model.rider, PLAYER_LOOKS[this.character % PLAYER_LOOKS.length].look)
    if (vehicle.kind === 'auto') vehicle.model.body.add(this.passenger)
    this.before = placeOf(vehicle)
    this.showRiders()
  }

  /** The vehicle stays where it is, for anyone to take. force is for when someone else has it now. */
  getOut(force = false) {
    const { vehicle } = this
    if (!vehicle) return
    const { car } = vehicle
    if (!force && Math.abs(car.speed) > GET_OUT_SPEED) return
    const spot = placeToStepOut(vehicle, this.solidsNear(car.x, car.z, vehicle), groundHeight)
    if (!spot && !force) return
    vehicle.moveTo(placeOf(vehicle)) // Stops it completely.
    vehicle.model.rider.visible = false
    Object.assign(this.walker, spot ?? { x: car.x, y: car.y, z: car.z }, { heading: car.heading, speed: 0, fall: 0 })
    this.vehicle = null
    this.before = placeOf({ car: this.walker })
    this.showRiders()
    if (!force) this.page.onPark(claimOf(vehicle))
  }

  /** The vehicle being driven, for the server. */
  get driving(): Claim | null {
    return this.vehicle && claimOf(this.vehicle)
  }

  /** Puts vehicles where the server says they are, after other players used them. */
  private syncVehicles() {
    const { vehicles, goneVehicles, me } = this.roster
    for (const id of goneVehicles.splice(0)) if (this.vehicle?.id !== id) this.garage.remove(id)
    for (const [id, shared] of vehicles) {
      if (this.seen.get(id) === shared) continue
      this.seen.set(id, shared)
      if (shared.driver === me || this.vehicle?.id === id) continue
      this.city.takeParked(id)
      const here = this.garage.find(id)?.car
      if (shared.driver) this.garage.remove(id)
      else if (!here || Math.hypot(here.x - shared.x, here.z - shared.z) > 0.3) this.garage.put(shared)
    }
  }
  private readonly seen = new Map<string, SharedVehicle>()

  /** A fresh copy of the player's state. Multiplayer can read this about 10 times a second. */
  get player(): PlayerState {
    const { x, z, heading, speed } = this.vehicle?.car ?? this.walker
    return {
      x: round(x), y: round(this.height), z: round(z),
      heading: round(tidyAngle(heading)),
      mode: this.mode,
      vehicle: this.vehicle?.kind ?? null,
      speed: round(speed),
      area: areaAt(x, z).id,
    }
  }

  /** Where the player is now, for the maps. */
  get place(): Place {
    return this.spot
  }

  private get spot(): Spot {
    return placeOf(this.vehicle ?? { car: this.walker })
  }

  jumpTo(id: AreaId) {
    this.goTo(AREAS.find((area) => area.id === id)!.arrive)
  }

  backToStart() {
    this.goTo(START)
  }

  /** Vehicles arrive on the road, people on the footpath next to it. */
  private goTo(place: Place) {
    this.city.load(place.x, place.z, 0)
    this.teleport(this.vehicle ? place : this.footpathBy(place))
  }

  /** The closest free spot on the footpath beside a road. taken is where others stand. */
  private footpathBy(place: Place, taken: { x: number; z: number }[] = []): Place {
    for (let i = 0; i < 30; i++) {
      const along = Math.ceil(i / 2) * 1.3 * (i % 2 ? 1 : -1)
      const [x, z] = [place.x - Math.sin(place.heading) * along, place.z - Math.cos(place.heading) * along]
      const road = nearestRoad(x, z)
      if (!road) continue
      const spot = { ...sideOf(road, x, z), heading: place.heading }
      if (groundHeight(spot.x, spot.z) < KERB || taken.some((other) => Math.hypot(other.x - spot.x, other.z - spot.z) < 1.1)) continue
      if (!this.obstacles.near(spot.x, spot.z).some((o) => inTheWay(o, KERB, PERSON) && overlap(spot.x, spot.z, BODY_RADIUS + 0.15, o))) return spot
    }
    return place
  }

  /** People who enter start side by side on the footpath, close enough to talk. */
  lineUp() {
    if (this.vehicle || Math.hypot(this.walker.x - START.x, this.walker.z - START.z) > 25) return
    const now = performance.now()
    this.teleport(this.footpathBy(START, [...this.roster.players.values()].map(({ track }) => track.at(now))))
  }

  /** Moves the player, and the vehicle if they are in one. */
  teleport(place: Place) {
    this.voices.stop()
    this.events.stop()
    this.leaveBat()
    this.scenes.clear()
    this.ride.cancel()
    this.takeover.cancel()
    this.endLesson()
    this.city.load(place.x, place.z, 0)
    const spot: Spot = { x: place.x, y: this.floorAt(place.x, place.z, 0.2), z: place.z, heading: place.heading }
    if (this.vehicle) this.vehicle.moveTo(spot)
    else Object.assign(this.walker, spot, { speed: 0, fall: 0 })
    this.before = spot
    this.height = spot.y
    this.stuck = 0
    this.follow.snap(place.heading)
    this.crowd.restart()
  }

  /** Changes the player's character. */
  setLook(look: number) {
    if (look === this.character) return
    this.character = look
    this.scene.remove(this.person.root)
    if (this.vehicle) setRider(this.vehicle.model.rider, PLAYER_LOOKS[look % PLAYER_LOOKS.length].look)
    this.person = new Person(look)
    this.scene.add(this.person.root)
    if (this.scenes.batting) this.person.pose = 'bat'
    this.showRiders()
  }

  private turning = 0
  private stick: [right: number, forward: number] | null = null
  /** Buttons and keys being held right now. */
  press(held: Set<Control>) {
    const { input } = this
    input.throttle = Number(held.has('go')) - Number(held.has('back'))
    // The arrow keys steer a vehicle. On foot they turn the view, because many touchpads stop working while a key is down.
    this.turning = Number(held.has('look-left')) - Number(held.has('look-right'))
    input.steer = Number(held.has('left')) - Number(held.has('right')) + (this.vehicle ? this.turning : 0)
    input.handbrake = held.has('stop')
    input.run = held.has('run')
    // Pressing Run must not stop the thumb pad, which only reports when it moves.
    if (this.vehicle) this.stick = null
    else if (this.stick && !input.throttle && !input.steer) this.setWalk(...this.stick)
  }

  /** The phone joystick. Each value is from -1 to 1. */
  setWalk(right: number, forward: number) {
    this.stick = right || forward ? [right, forward] : null
    // Pushed to the edge it is a jog. Before that, a walk.
    const far = Math.hypot(right, forward)
    const fast = far > 0.92
    const more = fast ? 1 / far : Math.min(1.25, 1 / Math.max(far, 0.01))
    this.input.fast = fast
    this.input.steer = -right * more
    this.input.throttle = forward * more
  }

  /** The C key: changes between walking and jogging. */
  toggleFast() {
    if (!this.vehicle) this.input.fast = !this.input.fast
  }

  /** Dragging with the mouse or a finger looks around. */
  look(dx: number, dy: number) {
    this.follow.drag(dx, dy)
  }

  /** The E key: real people first, then your passenger, then someone of the city. */
  askNearest() {
    if (this.overhead.nearest) this.overhead.ask(this.overhead.nearest)
    else if (this.ride.stage === 'close') this.ride.pickUp()
    else if (this.student) this.startLesson(this.student)
  }

  /** The T key: the meaning of what was said last. */
  openLastLine() {
    const { last } = this.voices
    if (last) this.page.onPhrase(phraseOf(last))
  }

  private pressTag(id: string, onAsk: (id: string) => void) {
    if (id === 'passenger') this.ride.pickUp()
    else if (id === 'voice' || id === 'mission') return
    else if (id !== 'local') onAsk(id)
    else if (this.student) this.startLesson(this.student)
  }

  /** The person of the city who could teach you now. */
  private get student() {
    if (this.mode !== 'walking' || this.talking || this.lesson || this.mission.actor || this.overhead.nearest) return null
    return this.crowd.nearestTo(this.walker.x, this.walker.z, LEARN_DISTANCE)
  }

  private startLesson(member: Member) {
    const { id, character, trade } = member
    const situation = trade ?? TOPICS[character.role] ?? 'chat'
    this.lesson = { id, name: character.name, job: jobOf(member), woman: character.look.female === true, situation }
    this.crowd.held = id
    this.sound.setQuiet(true)
    const { walker } = this
    walker.heading = Math.atan2(walker.x - member.x, walker.z - member.z)
    this.resize()
  }

  endLesson() {
    if (!this.lesson) return
    const teacher = this.crowd.find(this.lesson.id)
    if (teacher) teacher.person.pose = teacher.job === 'shop' ? 'serve' : teacher.job === 'group' ? 'listen' : 'rest'
    this.lesson = this.lessonLine = null
    this.crowd.held = null
    this.sound.setQuiet(this.talking)
    this.resize()
  }

  /** Shows a phrase above the head of the person who teaches it. */
  sayAbove(line: Phrase | null) {
    this.lessonLine = line
    const teacher = this.lesson && this.crowd.find(this.lesson.id)
    if (teacher) teacher.person.pose = line ? 'talk' : 'listen'
  }

  /** Starts the place of a mission. Gives the directions that exist there. */
  openMission(id: string, info: MissionInfo, needs: string | null) {
    this.endLesson()
    this.ride.cancel()
    return this.mission.open(id, info, this.place, needs)
  }

  closeMission() {
    this.missionLine = null
    this.mission.close()
    this.faceMission(false)
  }

  /** What the person of the mission says, above their head. */
  sayInMission(line: Phrase | null) {
    this.missionLine = line
  }

  /** The talk with the person of the mission begins or ends. */
  faceMission(on: boolean) {
    const { actor } = this.mission
    this.crowd.held = on && actor ? actor.id : null
    this.sound.setQuiet(on || this.talking)
    if (on && actor && this.mode === 'walking') {
      const { walker } = this
      walker.heading = Math.atan2(walker.x - actor.x, walker.z - actor.z)
      this.before.heading = walker.heading
      this.follow.snap(walker.heading + 0.45)
    }
    this.facing = on
    this.resize()
  }
  private facing = false

  /** Looks at the corner, so left on the screen is the left that the person means. */
  followMission() {
    const { heading } = this.mission
    this.mission.follow()
    if (this.mode !== 'walking') return
    this.walker.heading = this.before.heading = heading
    this.follow.snap(heading)
  }

  private guests(): Guest[] {
    const list: Guest[] = []
    for (const { who, line } of this.film?.said ?? []) {
      list.push({ id: `film-${who.id}`, name: '', state: '', button: null, place: { x: who.x, y: who.height, z: who.z, top: 1.72 * (who.character.look.height ?? 1) + 0.25 }, big: line.kannada, small: '', loose: true })
    }
    if (this.film?.silent) return list
    const tag = (id: string, me: Member, button: string | null, line: Phrase | null = null) => list.push({
      id, name: me.character.name, state: `AI · ${id === 'passenger' ? 'passenger' : jobOf(me)}`, button,
      place: { x: me.x, y: me.height, z: me.z, top: 1.72 * (me.character.look.height ?? 1) + 0.25 }, big: line?.kannada ?? '', small: line?.say ?? '', phrase: line,
    })
    const { stage, person } = this.ride
    if (person && (stage === 'waiting' || stage === 'close')) tag('passenger', person, stage === 'close' ? `🛺 ${text('getIn')}` : null)
    const teacher = this.lesson && this.crowd.find(this.lesson.id)
    if (teacher) tag('local', teacher, null, this.lessonLine)
    else if (this.student) tag('local', this.student, `🗣 ${text('talkTo', { name: this.student.character.name })}`)
    const { actor } = this.mission
    if (actor) {
      tag('mission', actor, null, this.missionLine)
      list.at(-1)!.state = 'AI'
    }
    const spoken = this.voices.now
    // One tag for each person is enough.
    if (spoken && spoken.who !== this.student) tag('voice', spoken.who, null, phraseOf(spoken.line))
    if (spoken) Object.assign(list.at(-1)!, { big: spoken.line.kannada, small: spoken.line.say, phrase: phraseOf(spoken.line), loose: spoken.who !== this.student })
    return list
  }

  /** A talk started with this person, or ended (null). */
  setTalk(id: string | null) {
    this.talking = id !== null
    if (this.talking) this.endLesson()
    this.sound.setQuiet(this.talking)
    this.resize()
    const other = id && this.others.places.get(id)
    if (!other || this.mode !== 'walking') return
    // Turn to face each other, like people do.
    const { walker } = this
    walker.heading = Math.atan2(walker.x - other.x, walker.z - other.z)
    this.before.heading = walker.heading
    this.follow.snap(walker.heading + 0.45) // A little to the side, so both people can be seen.
  }

  horn() {
    if (!this.vehicle) return
    this.sound.horn(this.vehicle.kind)
    this.scenes.honk(this.vehicle.car.x, this.vehicle.car.z)
  }

  save(): Saved {
    this.scenes.clear()
    this.takeover.cancel()
    return { driving: this.vehicle?.id ?? null, walker: { ...this.walker }, vehicles: this.garage.claims() }
  }

  private restore({ driving, walker, vehicles }: Saved) {
    Object.assign(this.walker, walker)
    for (const { id } of vehicles) this.city.takeParked(id)
    const mine = vehicles.find(({ id }) => id === driving)
    if (mine) this.getIn(this.garage.build(mine, groundHeight(mine.x, mine.z)))
    this.before = this.spot
    this.follow.snap(this.before.heading)
  }

  dispose() {
    this.closed = true
    this.sound.close()
    this.renderer.setAnimationLoop(null)
    this.resizeWatcher.disconnect()
    this.city.life.stop()
    freeMemory(this.scene)
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
    this.overhead.root.remove()
  }

  private frame(time: number) {
    // After switching tabs a lot of time has passed. Never catch up more than 0.1 seconds.
    const passed = (time - this.lastTime) / 1000
    const dt = Math.min(0.1, passed)
    this.lastTime = time
    this.keepSmooth(passed)

    // Physics always moves in equal steps, so slow phones and fast laptops behave the same.
    this.unusedTime += dt
    while (this.unusedTime >= STEP) {
      this.step()
      this.unusedTime -= STEP
    }
    this.moveTraffic(dt)
    this.draw(dt, this.unusedTime / STEP)
  }

  /** If pictures stay slow for about two seconds, make one thing lighter. Smooth matters more than pretty. */
  private keepSmooth(dt: number) {
    if (dt > 1.5) return // The tab was hidden.
    const target = this.gap === STEADY_GAP ? 27 : this.quality.target
    this.slowness = Math.max(0, this.slowness + (dt > 1 / target ? dt : -dt * 2))
    if (this.slowness < 2) return
    this.slowness = 0
    // First fewer pixels, then a few people less, then a steady 30, then lighter and lighter.
    if (this.sharpness > 1) this.setSharpness(Math.max(1, this.sharpness * 0.8))
    else if (this.relief === 1 && this.gap < STEADY_GAP) this.gap = STEADY_GAP
    else if (this.relief < 2) {
      this.crowd.thin(0.7)
      this.traffic.thin(0.7)
      this.relief++
    } else if (this.relief === 2) {
      this.shadowEvery = 4
      this.relief++
    } else if (this.sharpness > 0.7) this.setSharpness(Math.max(0.7, this.sharpness * 0.85))
    else if (dt > 1 / 14 && !this.told) {
      this.told = true
      this.page.onTrouble('slow')
    }
  }

  private told = false

  private setSharpness(sharpness: number) {
    this.sharpness = sharpness
    this.renderer.setPixelRatio(sharpness)
  }

  /** Everyone else in the city moves. Traffic stops for the player and goes around vehicles that stand still. */
  private moveTraffic(dt: number) {
    this.film?.update(dt)
    const { x, z, heading } = this.place
    this.syncVehicles()
    this.garage.update(x, z, this.quality.view, this.floorAt)
    const ready = this.takeover.update(dt, { x, z, heading })
    if (ready && !this.vehicle) return this.getIn(ready)
    const things: Thing[] = this.vehicle ? thingsOf(this.vehicle) : [{ x, z, r: 0.5 }]
    things.push(...this.crowd.onRoad(), ...this.animals.things())
    this.traffic.update(dt, things, [...this.garage.things(this.vehicle), ...this.scenes.things()], x, z, heading)
    const heavies = this.traffic.heavies()
    if (this.vehicle) {
      const { car, kind } = this.vehicle
      const { halfWidth, bumpers } = VEHICLES[kind]
      heavies.push({ x, z, heading, speed: car.speed, halfWidth, nose: bumpers[0] + halfWidth })
    }
    const player = { x, z, heading, walking: this.mode === 'walking' }
    this.crowd.update(dt, player, heavies, this.obstacles, this.quality.view)
    this.animals.update(dt, player, heavies)
    this.signals.update(dt, x, z)
    this.events.update(dt, this.talking)
    if (this.talking || this.mission.actor) this.leaveBat()
    this.scenes.update(dt, { x, z, heading, person: this.person }, this.talking || this.mission.actor !== null)
    const inAuto = this.vehicle?.kind === 'auto' && !this.mission.actor
    this.ride.update(dt, { x, z, heading, speed: this.vehicle?.car.speed ?? 0 }, inAuto, this.talking)
    this.passenger.visible = this.ride.inside
    if (!this.talking) this.mission.update(dt, player)
    this.voices.update(dt, { x, z, heading }, this.talking || this.lesson !== null || this.mission.actor !== null || this.ride.inside)
    this.sound.street(dt, this.crowd.near(x, z, 30) / 12, this.traffic.near(x, z, 60) / 8)
    // Walking away ends the lesson.
    const teacher = this.lesson && this.crowd.find(this.lesson.id)
    if (this.lesson && (!teacher || Math.hypot(teacher.x - x, teacher.z - z) > 6)) this.endLesson()
  }

  private step() {
    if (this.vehicle) {
      const { car, kind } = this.vehicle
      this.before = placeOf(this.vehicle)
      const solids = this.solidsNear(car.x, car.z, this.vehicle)
      const inside = drive(car, this.input, VEHICLES[kind], solids, STEP, groundHeight)
      this.checkStuck(car, this.input.throttle !== 0, inside, solids)
    } else if (this.scenes.batting || this.film) this.before = this.spot
    else {
      const { walker, input } = this
      this.before = placeOf({ car: walker })
      const solids = this.solidsNear(walker.x, walker.z)
      const wish = { forward: input.throttle, right: -input.steer, run: input.run, fast: input.fast }
      const inside = walk(walker, wish, this.follow.yaw, solids, STEP, groundHeight)
      this.checkStuck(walker, input.throttle !== 0 || input.steer !== 0, inside, solids)
    }
  }

  /** The city, parked vehicles, traffic, cows and signals: everything to bump into here. */
  private solidsNear(x: number, z: number, except?: Vehicle): Obstacle[] {
    return [...this.obstacles.near(x, z), ...this.garage.obstacles(except), ...this.traffic.obstaclesNear(x, z), ...this.animals.obstaclesNear(x, z), ...this.signals.obstaclesNear(x, z), ...this.scenes.obstaclesNear(x, z)]
  }

  /** The surface someone stands on at a place: road, footpath, step or platform. from is how high they were. */
  readonly floorAt = (x: number, z: number, from: number) => standingHeight(x, z, from, this.city.obstacles.near(x, z), groundHeight)

  /** Seconds that something has been wrong with where the player is. */
  private stuck = 0
  private trap = { x: 0, z: 0, seconds: 0, ways: new Map<number, number>() }

  /** Below the world, inside something solid, or shut in on all sides: back to the nearest footpath. */
  private checkStuck(me: { x: number; y: number; z: number; heading: number }, trying: boolean, inside: number, solids: Obstacle[]) {
    if (me.y < groundHeight(me.x, me.z) - 1.5) return this.rescue()
    this.stuck = inside > 0.06 ? this.stuck + STEP : 0
    if (this.stuck > 1) return this.rescue()
    const { trap } = this
    if (Math.hypot(me.x - trap.x, me.z - trap.z) > 0.6) Object.assign(trap, { x: me.x, z: me.z, seconds: 0, ways: new Map() })
    if (!trying) return
    trap.seconds += STEP
    // Pushing against one wall is fine. Trying four different ways without getting anywhere is not.
    // A way counts after half a second, because turning around sweeps past all of them.
    const way = this.mode === 'walking' ? Math.round(me.heading / (Math.PI / 4)) & 7 : Math.sign(this.input.throttle)
    trap.ways.set(way, (trap.ways.get(way) ?? 0) + STEP)
    const tried = [...trap.ways.values()].filter((seconds) => seconds > 0.5).length
    if (trap.seconds > 5 && tried >= (this.mode === 'walking' ? 4 : 2) && solids.length) this.rescue()
  }

  /** The nearest free place on a footpath. */
  private rescue() {
    const { x, z } = this.place
    const { vehicle } = this
    const driving = vehicle !== null
    const body = driving ? bodyOf(VEHICLES[vehicle.kind]) : PERSON
    const fits = (px: number, pz: number, r: number) => {
      const solids = this.solidsNear(px, pz, vehicle ?? undefined)
      const y = floorBelow(px, pz, 0.2, body, solids, groundHeight)
      return !solids.some((o) => inTheWay(o, y, body) && overlap(px, pz, r, o))
    }
    this.stuck = 0
    this.trap = { x, z, seconds: 0, ways: new Map() }
    for (let far = 0; far < 60; far += 2) {
      for (let i = 0; i < (far ? 12 : 1); i++) {
        const [px, pz] = [x + Math.cos(i * 0.5236) * far, z + Math.sin(i * 0.5236) * far]
        const road = nearestRoad(px, pz)
        if (!road) continue
        // A vehicle goes back to its lane, a person to the footpath on their side.
        const place = driving ? stopOnRoad(px, pz, vehicle.car.heading) : sideOf(road, x, z)
        // Some strips between two carriageways are drawn as road.
        if (!driving && groundHeight(place.x, place.z) < KERB) continue
        if (fits(place.x, place.z, driving ? 1.4 : BODY_RADIUS + 0.1)) return this.teleport(place)
      }
    }
    this.jumpTo(areaAt(x, z).id)
  }

  private shapes: ShapesView | null = null
  /** The F3 key: draws every collision shape around the player. */
  showShapes() {
    if (this.shapes) {
      this.scene.remove(this.shapes.lines)
      this.shapes.lines.geometry.dispose()
      this.shapes = null
    } else {
      this.shapes = new ShapesView()
      this.scene.add(this.shapes.lines)
    }
  }

  /** share is how far we are between the last step and the next one, from 0 to 1. */
  private draw(dt: number, share: number) {
    const { vehicle } = this
    const driving = vehicle !== null
    const now = vehicle?.car ?? this.walker
    const at = {
      x: THREE.MathUtils.lerp(this.before.x, now.x, share),
      y: THREE.MathUtils.lerp(this.before.y, now.y, share),
      z: THREE.MathUtils.lerp(this.before.z, now.z, share),
      heading: THREE.MathUtils.lerp(this.before.heading, now.heading, share),
    }
    // Climb kerbs and steps smoothly. A fall is drawn as it is.
    this.height += (at.y - this.height) * Math.min(1, (now.fall ? 60 : 14) * dt)
    if (vehicle) vehicle.draw(at, this.height, dt)
    else this.person.draw(at.x, this.height, at.z, at.heading, now.speed, dt)

    const kind = this.lastKind
    const view = driving ? VIEWS[kind] : WALK_VIEW
    const speedShare = Math.abs(now.speed) / (driving ? VEHICLES[kind].topSpeed : RUN_SPEED * 3)
    const target = vehicle ? vehicle.model.root : this.person.root
    if (!vehicle) this.follow.turn(this.turning * 2.3 * dt)
    this.follow.update(target.position, at.heading, view, speedShare, driving, this.obstacles.around(at.x, at.z), this.cameraFloor, dt)
    this.film?.aim(this.follow.camera)
    this.shapes?.update(at.x, at.z, () => [...this.obstacles.all, ...this.garage.obstacles(), ...this.traffic.obstaclesNear(at.x, at.z), ...this.animals.obstaclesNear(at.x, at.z), ...this.signals.obstaclesNear(at.x, at.z), ...this.scenes.obstaclesNear(at.x, at.z)])
    this.traffic.hideAround(this.follow.camera.position)
    this.moveSun(at)
    this.showWeather()
    this.backdrop.group.position.set(at.x, 0, at.z)
    this.city.load(at.x, at.z, 4)
    this.city.showNear(at.x, at.z, this.quality.view, this.follow.camera)
    this.city.life.update(dt, at.x, at.z, this.quality.view)
    this.others.update(dt, this.floorAt, this.quality.view, at)
    const top = driving ? VEHICLES[kind].height + 0.5 : 2.05
    const { clientWidth, clientHeight } = this.container
    this.overhead.update(this.others.places, this.guests(), { ...at, y: this.height, top }, this.follow.camera, clientWidth, clientHeight)
    // Players come first, because there are only so many umbrellas.
    this.events.rain.cover([
      { person: this.person, wants: !driving && !this.scenes.batting && !this.film },
      ...this.others.people.map((person) => ({ person, wants: true })),
      ...this.crowd.members.map((me) => ({ person: me.person, wants: me.job === 'walk' })),
    ])
    this.page.onSpeed(Math.round(Math.abs(now.speed) * 3.6))
    this.reportStatus()
    this.sound.drive(kind, driving ? speedShare : 0, vehicle?.car.pedal ?? 0, driving)
    if (!driving) this.sound.footsteps(now.speed * dt)
    this.renderer.shadowMap.needsUpdate = this.pictures++ % this.shadowEvery === 0
    this.renderer.render(this.scene, this.follow.camera)
  }

  /** The highest surface below the camera. */
  private readonly cameraFloor = (x: number, z: number, y: number) => floorBelow(x, z, y, CAMERA, this.obstacles.near(x, z), groundHeight)

  /** Tells the page only when something changed, because re-drawing the page is slow. */
  private reportStatus() {
    const { mode, vehicle, walker } = this
    const near = vehicle || this.takeover.busy ? null : this.takeover.nearest(walker.x, walker.z)
    const status: Status = {
      mode,
      vehicle: near?.claim.kind ?? this.lastKind,
      canSwitch: vehicle ? Math.abs(vehicle.car.speed) <= GET_OUT_SPEED : near !== null,
      area: areaAt(this.place.x, this.place.z).id,
      near: this.overhead.nearest,
      lesson: this.lesson,
      ride: this.ride.status,
      event: this.events.current,
      scene: this.talking ? null : this.scenes.status(this.place),
      mission: this.mission.status,
    }
    const text = JSON.stringify(status)
    if (text === this.lastStatus) return
    this.lastStatus = text
    this.page.onStatus(status)
  }

  private showRiders() {
    if (this.vehicle) this.vehicle.model.rider.visible = true
    this.person.root.visible = this.mode === 'walking'
  }

  private addLight() {
    this.scene.add(new THREE.HemisphereLight(0xcfdcf0, 0x9a8a74, 1.7))
    this.reflectSky()
    this.sun.castShadow = true
    this.sun.shadow.mapSize.setScalar(this.quality.shadowSize)
    this.sun.shadow.normalBias = 0.12
    this.sun.shadow.radius = 2.5
    this.sun.shadow.bias = -0.0015
    const view = this.sun.shadow.camera
    view.left = view.bottom = -this.quality.shadowReach
    view.right = view.top = this.quality.shadowReach
    view.far = 320
    this.scene.add(this.sun, this.sun.target)
  }

  /** Takes a picture of the sky all around. Glass, paint, water and the road reflect it. */
  private reflectSky() {
    if (this.closed) return
    const { sky } = this.backdrop
    const camera = new THREE.PMREMGenerator(this.renderer)
    const skyOnly = new THREE.Scene()
    skyOnly.add(sky.clone())
    sky.material.uniforms.asLight.value = 1
    this.scene.environment?.dispose()
    this.scene.environment = camera.fromScene(skyOnly, 0.02, 1, 1000).texture
    sky.material.uniforms.asLight.value = 0
    camera.dispose()
  }
  private closed = false

  private wetness = 0
  /** Rain makes the light softer, the air thicker and the road shiny. */
  private showWeather() {
    const share = this.events.rain.share
    if (share === this.wetness) return
    this.wetness = share
    const { view } = this.quality
    const fog = this.scene.fog as THREE.Fog
    fog.color.lerpColors(DRY, WET, share)
    fog.near = view * 0.16 * (1 - share * 0.6)
    fog.far = view * (1 - share * 0.25)
    this.sun.intensity = SUNLIGHT * (1 - share * 0.72)
    this.renderer.toneMappingExposure = EXPOSURE - share * 0.12
    this.city.setWet(share)
    this.backdrop.sky.material.uniforms.gloom.value = share * 0.85
  }

  /** Shadows are only drawn near the player, so the sun moves along. Whole steps stop them flickering. */
  private moveSun(at: { x: number; z: number; heading: number }) {
    const x = Math.round((at.x - Math.sin(at.heading) * this.quality.shadowReach * 0.5) / 5) * 5
    const z = Math.round((at.z - Math.cos(at.heading) * this.quality.shadowReach * 0.5) / 5) * 5
    this.sun.target.position.set(x, 0, z)
    this.sun.position.copy(SUN_DIRECTION).multiplyScalar(160).add(this.sun.target.position)
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.container
    if (!width || !height) return
    this.renderer.setSize(width, height)
    this.follow.camera.aspect = width / height
    this.follow.camera.fov = width < height ? 74 : 58 // A tall phone screen needs a wider view.
    // On a tall phone the talk panel covers the middle, so move the picture up.
    if ((this.talking || this.lesson || this.facing) && width < height) this.follow.camera.setViewOffset(width, height, 0, height * 0.17, width, height)
    else this.follow.camera.clearViewOffset()
    this.follow.camera.updateProjectionMatrix()
  }
}

const thingsOf = ({ car, kind }: Vehicle): Thing[] => VEHICLES[kind].bumpers.map((along) => ({ x: car.x - Math.sin(car.heading) * along, z: car.z - Math.cos(car.heading) * along, r: VEHICLES[kind].halfWidth }))

function placeOf({ car }: Pick<Vehicle, 'car'> | { car: Walker }): Spot {
  return { x: car.x, y: car.y, z: car.z, heading: car.heading }
}

/** The middle of the footpath along a road, on the side where the player is. */
function sideOf(road: OnRoad, x: number, z: number): Place {
  const side = (x - road.x) * road.dz - (z - road.z) * road.dx > 0 ? 1 : -1
  const out = road.edge.half + FOOTPATH * 0.68
  return { x: road.x + road.dz * side * out, z: road.z - road.dx * side * out, heading: Math.atan2(-road.dx, -road.dz) }
}

const SHARED = new Set<THREE.Material>([PAINT, GLOW, GLASS])

/** The graphics card doesn't clean up by itself. */
function freeMemory(root: THREE.Object3D) {
  root.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return
    if (!part.geometry.userData.shared) part.geometry.dispose()
    if (part instanceof THREE.SkinnedMesh) part.skeleton.dispose()
    if (part instanceof THREE.InstancedMesh) part.dispose()
    const materials: THREE.Material[] = Array.isArray(part.material) ? part.material : [part.material]
    for (const material of materials) {
      if (material.userData.shared) continue // Used again by the next game.
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose()
      if (!SHARED.has(material)) material.dispose()
    }
  })
}
