import * as THREE from 'three'
import { floorBelow, inTheWay, overlap, PERSON, standingHeight, type Obstacle, type ObstacleGrid } from './collisions.ts'
import { bodyOf, drive, VEHICLES, type DriveInput, type VehicleKind } from './driving.ts'
import { text } from '../text/text.ts'
import { meaningOf } from './fun/lines.ts'
import { GLASS, GLOW, PAINT } from './modelBuilder.ts'
import { FollowCamera, type View } from './followCamera.ts'
import type { Local, Phrase } from './fun/aiTalk.ts'
import { MissionStage, type MissionInfo, type MissionStatus } from './fun/mission.ts'
import { Ride, type RideStatus } from './fun/ride.ts'
import { StreetEvents, type EventKind } from './fun/streetEvents.ts'
import { StreetVoices } from './fun/streetVoices.ts'
import { Garage, placeToStepOut } from './garage.ts'
import { Animals } from './people/animals.ts'
import { Crowd, type Member } from './people/crowd.ts'
import { PLAYER_LOOKS } from './people/looks.ts'
import { setPictureShare } from './people/models.ts'
import { Person } from './person.ts'
import { round, tidyAngle, type PlayerState } from './playerState.ts'
import { QUALITY, type Quality, type QualitySettings } from './quality.ts'
import type { Thing } from './route.ts'
import { Sound } from './sound.ts'
import { Traffic } from './traffic.ts'
import { SignalPosts } from './street/signalPosts.ts'
import type { Vehicle } from './vehicles/index.ts'
import { seatedPerson, setRider } from './vehicles/model.ts'
import { BODY_RADIUS, RUN_SPEED, walk, type Walker } from './walking.ts'
import { City } from './world/index.ts'
import { nearestRoad, type OnRoad } from './world/network.ts'
import { ShapesView } from './world/shapesView.ts'
import { AREAS, areaAt, FOOTPATH, groundHeight, KERB, stopOnRoad, type AreaId, type Place } from './world/plan.ts'
import type { Roster } from '../live/roster.ts'
import { OtherPlayers } from '../live/otherPlayers.ts'
import { Overhead, type Guest } from '../live/overhead.ts'
import { FOG_COLOR, makeBackdrop, SUN_DIRECTION } from './world/sky.ts'

const STEP = 1 / 60
const CAMERA = { climb: 0.3, tall: 0.3, feet: 0.2 }
type Spot = Place & { y: number }
const SUNLIGHT = 4
const EXPOSURE = 0.82
// India drives on the left. This looks up the main road towards the landmark.
const START: Place = AREAS[0].arrive
/** Parked at the kerb, this many metres behind the start. */
const behind = (metres: number, side: number) =>
  stopOnRoad(START.x + Math.sin(START.heading) * metres, START.z + Math.cos(START.heading) * metres, START.heading, side)
const VIEWS: Record<VehicleKind, View> = {
  auto: { back: 6.4, up: 3, lookUp: 1.3 },
  scooter: { back: 5.2, up: 2.5, lookUp: 1.2 },
  bus: { back: 13.5, up: 6, lookUp: 2.4 },
}

const WALK_VIEW: View = { back: 3.8, up: 2.1, lookUp: 1.45 }
const GET_OUT_SPEED = 1.5
const LEARN_DISTANCE = 3.2
const JOBS: Record<Member['character']['role'], string> = {
  boy: 'student', girl: 'student', uncle: 'neighbour', aunty: 'neighbour', student: 'student', office: 'office worker', elder: 'elder', shop: 'shopkeeper',
}
/** What people like to talk about first. Shopkeepers talk about their shop. */
const TOPICS: Partial<Record<Member['character']['role'], string>> = { student: 'college', office: 'office', uncle: 'room', elder: 'way' }
const DRY = new THREE.Color(FOG_COLOR)
const WET = new THREE.Color(0x8f969c)

export type Control = 'go' | 'back' | 'left' | 'right' | 'stop' | 'run'
type Controls = DriveInput & { run: boolean }
/** Everything needed to carry on from the same spot after changing the quality. */
export type Saved = { mode: Status['mode']; vehicle: VehicleKind; walker: Walker; places: Spot[] }
/** What the page needs to know to show the right buttons. */
export type Status = { mode: 'driving' | 'walking'; vehicle: VehicleKind; canSwitch: boolean; area: AreaId; near: string | null; lesson: Local | null; ride: RideStatus | null; event: EventKind | null; mission: MissionStatus | null }

/** An even 30 pictures a second looks smoother than anything that jumps between 60 and 25. */
const STEADY_GAP = 26

/** Runs the 3D world: moves the player, draws everything and follows with the camera. */
export class CityGame {
  private readonly input: Controls = { throttle: 0, steer: 0, handbrake: false, run: false }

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
  readonly ride: Ride
  readonly mission: MissionStage
  private missionLine: Phrase | null = null
  readonly voices: StreetVoices
  private readonly signals = new SignalPosts()
  /** Sits in the back of the auto during a trip. */
  private readonly passenger = seatedPerson(0.62, 0.5, { model: 'Saree_1', female: true }, { reach: false })
  private lesson: Local | null = null
  private lessonLine: Phrase | null = null
  private readonly backdrop = makeBackdrop(() => this.reflectSky())
  private readonly roster: Roster
  private readonly others: OtherPlayers
  private readonly overhead: Overhead
  private readonly obstacles: ObstacleGrid
  private height = 0
  private readonly container: HTMLElement
  private readonly onSpeed: (kmh: number) => void
  private readonly onStatus: (status: Status) => void
  private lastStatus = ''
  private readonly resizeWatcher: ResizeObserver
  private readonly garage = new Garage([
    { kind: 'auto', ...START },
    { kind: 'scooter', ...behind(9, 0.82) },
    { kind: 'bus', ...behind(22, 0.62) },
  ])
  /** The vehicle being driven, or the last one used. */
  private vehicle = this.garage.find('auto')
  private mode: Status['mode'] = 'driving'
  private person = new Person()
  private character = 0
  private readonly walker: Walker = { x: 0, y: 0, z: 0, heading: 0, speed: 0, fall: 0 }
  /** Where the player was one step ago, to draw smoothly between steps. */
  private before: Spot = { ...START, y: 0 }
  private lastTime = 0
  private talking = false
  private sharpness: number
  private slowness = 0
  private readonly onTrouble: (trouble: 'slow' | 'broken') => void
  /** How many times the game has made itself lighter. */
  private relief = 0
  private shadowEvery: number
  private pictures = 0
  private unusedTime = 0
  /** Milliseconds between pictures, at least. A 120 Hz screen gets 60, which saves a lot of battery. */
  private gap = 10

  constructor(
    container: HTMLElement, quality: Quality, saved: Saved | null, roster: Roster,
    onSpeed: (kmh: number) => void, onStatus: (status: Status) => void, onAsk: (id: string) => void,
    /** Even the lightest city is too slow here, or the graphics stopped working. */
    onTrouble: (trouble: 'slow' | 'broken') => void,
  ) {
    this.onTrouble = onTrouble
    setPictureShare(quality === 'high' ? 1 : 0.5)
    this.roster = roster
    this.others = new OtherPlayers(roster)
    this.overhead = new Overhead(roster, (id) => this.pressTag(id, onAsk))
    this.quality = QUALITY[quality]
    this.city = new City(quality === 'high')
    this.traffic = new Traffic(this.quality.traffic)
    this.crowd = new Crowd(this.quality.people, this.city.counters, this.city.hangouts, this.floorAt)
    this.animals = new Animals(this.quality.dogs, this.quality.cows)
    this.events = new StreetEvents(this.crowd, this.animals, this.city.hangouts, this.city.obstacles, this.sound, quality === 'high')
    this.voices = new StreetVoices(this.crowd, this.sound)
    this.ride = new Ride(this.crowd, this.city.obstacles, this.sound)
    this.mission = new MissionStage(this.crowd, this.city)
    this.garage.find('auto').model.body.add(this.passenger)
    this.container = container
    this.onSpeed = onSpeed
    this.onStatus = onStatus
    this.renderer = new THREE.WebGLRenderer({ antialias: quality === 'high', powerPreference: 'high-performance' })
    this.renderer.domElement.addEventListener('webglcontextlost', () => {
      if (!this.closed) onTrouble('broken')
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
    this.scene.add(this.backdrop.group, this.city.group, this.traffic.group, this.crowd.group, this.animals.group, this.others.group, this.signals.group, this.events.group, this.ride.beacon, this.mission.group)
    this.obstacles = this.city.obstacles
    this.follow.snap(START.heading)
    if (saved) this.restore(saved)
    this.city.load(this.place.x, this.place.z, 0)
    for (const { car, model } of this.garage.vehicles) {
      car.y = this.floorAt(car.x, car.z, 0.2)
      model.root.position.set(car.x, car.y, car.z)
      model.root.rotation.y = car.heading
      this.scene.add(model.root)
    }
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

  /** Swaps places with another of your vehicles, so it arrives where you are. */
  setVehicle(kind: VehicleKind) {
    const next = this.garage.find(kind)
    if (this.mode !== 'driving' || next === this.vehicle) return
    const here = placeOf(this.vehicle)
    this.vehicle.moveTo(placeOf(next))
    next.moveTo(here)
    this.vehicle = next
    this.before = here
    this.showRiders()
  }

  /** The F key: get out if driving, get in if a vehicle is close. */
  switchMode() {
    if (this.mode === 'driving') {
      const { car } = this.vehicle
      if (Math.abs(car.speed) > GET_OUT_SPEED) return
      const spot = placeToStepOut(this.vehicle, this.solidsNear(car.x, car.z, this.vehicle), groundHeight)
      if (!spot) return
      this.vehicle.moveTo(placeOf(this.vehicle)) // Stops it completely.
      Object.assign(this.walker, spot, { heading: car.heading, speed: 0, fall: 0 })
      this.mode = 'walking'
      this.before = placeOf({ car: this.walker })
    } else {
      const vehicle = this.garage.within(this.walker.x, this.walker.z)
      if (!vehicle) return
      this.vehicle = vehicle
      this.mode = 'driving'
      this.before = placeOf(vehicle)
    }
    this.showRiders()
  }

  /** A fresh copy of the player's state. Multiplayer can read this about 10 times a second. */
  get player(): PlayerState {
    const driving = this.mode === 'driving'
    const { x, z, heading, speed } = driving ? this.vehicle.car : this.walker
    return {
      x: round(x), y: round(this.height), z: round(z),
      heading: round(tidyAngle(heading)),
      mode: this.mode,
      vehicle: driving ? this.vehicle.kind : null,
      speed: round(speed),
      area: areaAt(x, z).id,
    }
  }

  /** Where the player is now, for the maps. */
  get place(): Place {
    return this.spot
  }

  private get spot(): Spot {
    return placeOf(this.mode === 'driving' ? this.vehicle : { car: this.walker })
  }

  jumpTo(id: AreaId) {
    this.teleport(AREAS.find((area) => area.id === id)!.arrive)
  }

  backToStart() {
    this.teleport(START)
  }

  /** People who enter start side by side, close enough to talk: everyone takes the first free place. */
  lineUp() {
    const { x, z } = this.place
    if (this.mode !== 'driving' || Math.hypot(x - START.x, z - START.z) > 1) return
    const now = performance.now()
    const others = [...this.roster.players.values()].map(({ track }) => track.at(now))
    for (let slot = 0; slot < 12; slot++) {
      const ahead = Math.floor(slot / 2) * 12 + (slot % 2) * 5.5
      const across = slot % 2 ? -1.7 : 1.7
      const { x: sx, z: sz, heading } = stopOnRoad(START.x - Math.sin(START.heading) * ahead, START.z - Math.cos(START.heading) * ahead, START.heading)
      const place = { x: sx - Math.cos(heading) * across, z: sz + Math.sin(heading) * across, heading }
      if (others.some((other) => Math.hypot(other.x - place.x, other.z - place.z) < 3)) continue
      return this.teleport(place)
    }
  }

  /** Moves the player, and the vehicle if they are in one. */
  teleport(place: Place) {
    this.voices.stop()
    this.events.stop()
    this.ride.cancel()
    this.endLesson()
    this.city.load(place.x, place.z, 0)
    const spot: Spot = { x: place.x, y: this.floorAt(place.x, place.z, 0.2), z: place.z, heading: place.heading }
    if (this.mode === 'driving') this.vehicle.moveTo(spot)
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
    for (const { model } of this.garage.vehicles) setRider(model.rider, PLAYER_LOOKS[look % PLAYER_LOOKS.length].look)
    this.person = new Person(look)
    this.scene.add(this.person.root)
    this.showRiders()
  }

  /** Buttons and keys being held right now. */
  press(held: Set<Control>) {
    const { input } = this
    input.throttle = Number(held.has('go')) - Number(held.has('back'))
    input.steer = Number(held.has('left')) - Number(held.has('right'))
    input.handbrake = held.has('stop')
    input.run = held.has('run')
  }

  /** The phone joystick. Each value is from -1 to 1. */
  setWalk(right: number, forward: number) {
    this.input.steer = -right
    this.input.throttle = forward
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
    this.lesson = { id, name: character.name, job: JOBS[character.role], woman: character.look.female === true, situation }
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
    const tag = (id: string, me: Member, button: string | null, line: Phrase | null = null) => list.push({
      id, name: me.character.name, state: `AI · ${id === 'passenger' ? 'passenger' : JOBS[me.character.role]}`, button,
      place: { x: me.x, y: me.height, z: me.z, top: 1.72 * (me.character.look.height ?? 1) + 0.25 }, big: line?.kannada ?? '', small: line?.say ?? '',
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
    if (spoken && spoken.who !== this.student) {
      tag('voice', spoken.who, null)
      Object.assign(list.at(-1)!, { big: spoken.line.kannada, small: `${spoken.line.say} · ${meaningOf(spoken.line)}`, loose: true })
    } else if (spoken) Object.assign(list.at(-1)!, { big: spoken.line.kannada, small: `${spoken.line.say} · ${meaningOf(spoken.line)}` })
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
    if (this.mode !== 'driving') return
    this.sound.horn(this.vehicle.kind)
    this.events.honk(this.vehicle.car.x, this.vehicle.car.z)
  }

  save(): Saved {
    return { mode: this.mode, vehicle: this.vehicle.kind, walker: { ...this.walker }, places: this.garage.vehicles.map(placeOf) }
  }

  private restore(saved: Saved) {
    this.garage.vehicles.forEach((vehicle, i) => vehicle.moveTo(saved.places[i]))
    this.vehicle = this.garage.find(saved.vehicle)
    this.mode = saved.mode
    Object.assign(this.walker, saved.walker)
    this.before = this.spot
    this.follow.snap(this.before.heading)
  }

  dispose() {
    this.closed = true
    this.sound.close()
    this.renderer.setAnimationLoop(null)
    this.resizeWatcher.disconnect()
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
      this.onTrouble('slow')
    }
  }

  private told = false

  private setSharpness(sharpness: number) {
    this.sharpness = sharpness
    this.renderer.setPixelRatio(sharpness)
  }

  /** Traffic sees the player and all three of their vehicles, and stops for them. */
  private moveTraffic(dt: number) {
    const { x, z, heading } = this.place
    const things: Thing[] = this.garage.obstacles().filter((o) => o.kind === 'circle')
    if (this.mode === 'walking') things.push({ x, z, r: 0.5 })
    things.push(...this.crowd.onRoad(), ...this.animals.things())
    this.traffic.update(dt, things, x, z, heading)
    const heavies = this.traffic.heavies()
    if (this.mode === 'driving') {
      const { car, kind } = this.vehicle
      const { halfWidth, bumpers } = VEHICLES[kind]
      heavies.push({ x, z, heading, speed: car.speed, halfWidth, nose: bumpers[0] + halfWidth })
    }
    const player = { x, z, heading, walking: this.mode === 'walking' }
    this.crowd.update(dt, player, heavies, this.obstacles, this.quality.view)
    this.animals.update(dt, player, heavies)
    this.signals.update(dt, x, z)
    this.events.update(dt, player, this.talking)
    const inAuto = this.mode === 'driving' && this.vehicle.kind === 'auto' && !this.mission.actor
    this.ride.update(dt, { x, z, heading, speed: this.vehicle.car.speed }, inAuto, this.talking)
    this.passenger.visible = this.ride.inside
    if (!this.talking) this.mission.update(dt, player)
    this.voices.update(dt, { x, z, heading }, this.talking || this.lesson !== null || this.mission.actor !== null || this.ride.inside)
    this.sound.street(dt, this.crowd.near(x, z, 30) / 12, this.traffic.near(x, z, 60) / 8)
    // Walking away ends the lesson.
    const teacher = this.lesson && this.crowd.find(this.lesson.id)
    if (this.lesson && (!teacher || Math.hypot(teacher.x - x, teacher.z - z) > 6)) this.endLesson()
  }

  private step() {
    if (this.mode === 'driving') {
      const { car, kind } = this.vehicle
      this.before = placeOf(this.vehicle)
      const solids = this.solidsNear(car.x, car.z, this.vehicle)
      const inside = drive(car, this.input, VEHICLES[kind], solids, STEP, groundHeight)
      this.checkStuck(car, this.input.throttle !== 0, inside, solids)
    } else {
      const { walker, input } = this
      this.before = placeOf({ car: walker })
      const solids = this.solidsNear(walker.x, walker.z)
      const wish = { forward: input.throttle, right: -input.steer, run: input.run }
      const inside = walk(walker, wish, this.follow.yaw, solids, STEP, groundHeight)
      this.checkStuck(walker, input.throttle !== 0 || input.steer !== 0, inside, solids)
    }
  }

  /** The city, parked vehicles, traffic, cows and signals: everything to bump into here. */
  private solidsNear(x: number, z: number, except?: Vehicle): Obstacle[] {
    return [...this.obstacles.near(x, z), ...this.garage.obstacles(except), ...this.traffic.obstaclesNear(x, z), ...this.animals.obstaclesNear(x, z), ...this.signals.obstaclesNear(x, z)]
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
    const driving = this.mode === 'driving'
    const body = driving ? bodyOf(VEHICLES[this.vehicle.kind]) : PERSON
    const fits = (px: number, pz: number, r: number) => {
      const solids = this.solidsNear(px, pz, driving ? this.vehicle : undefined)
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
        const place = driving ? stopOnRoad(px, pz, this.vehicle.car.heading) : sideOf(road, x, z)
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
    const driving = this.mode === 'driving'
    const now = driving ? this.vehicle.car : this.walker
    const at = {
      x: THREE.MathUtils.lerp(this.before.x, now.x, share),
      y: THREE.MathUtils.lerp(this.before.y, now.y, share),
      z: THREE.MathUtils.lerp(this.before.z, now.z, share),
      heading: THREE.MathUtils.lerp(this.before.heading, now.heading, share),
    }
    // Climb kerbs and steps smoothly. A fall is drawn as it is.
    this.height += (at.y - this.height) * Math.min(1, (now.fall ? 60 : 14) * dt)
    if (driving) this.vehicle.draw(at, this.height, dt)
    else this.person.draw(at.x, this.height, at.z, at.heading, now.speed, dt)

    const { kind } = this.vehicle
    const view = driving ? VIEWS[kind] : WALK_VIEW
    const speedShare = Math.abs(now.speed) / (driving ? VEHICLES[kind].topSpeed : RUN_SPEED * 3)
    const target = driving ? this.vehicle.model.root : this.person.root
    this.follow.update(target.position, at.heading, view, speedShare, driving, this.obstacles.around(at.x, at.z), this.cameraFloor, dt)
    this.shapes?.update(at.x, at.z, () => [...this.obstacles.all, ...this.garage.obstacles(), ...this.traffic.obstaclesNear(at.x, at.z), ...this.animals.obstaclesNear(at.x, at.z), ...this.signals.obstaclesNear(at.x, at.z)])
    this.traffic.hideAround(this.follow.camera.position)
    this.moveSun(at)
    this.showWeather()
    this.backdrop.group.position.set(at.x, 0, at.z)
    this.city.load(at.x, at.z, 4)
    this.city.showNear(at.x, at.z, this.quality.view, this.follow.camera)
    this.others.update(dt, this.floorAt, this.quality.view, at)
    const top = !driving ? 2.05 : kind === 'bus' ? 3.6 : 2.3
    const { clientWidth, clientHeight } = this.container
    this.overhead.update(this.others.places, this.guests(), { ...at, y: this.height, top }, this.follow.camera, clientWidth, clientHeight)
    this.onSpeed(Math.round(Math.abs(now.speed) * 3.6))
    this.reportStatus()
    const { car } = this.vehicle
    this.sound.drive(kind, Math.abs(car.speed) / VEHICLES[kind].topSpeed, driving ? car.pedal : 0, driving)
    if (!driving) this.sound.footsteps(now.speed * dt)
    this.renderer.shadowMap.needsUpdate = this.pictures++ % this.shadowEvery === 0
    this.renderer.render(this.scene, this.follow.camera)
  }

  /** The highest surface below the camera. */
  private readonly cameraFloor = (x: number, z: number, y: number) => floorBelow(x, z, y, CAMERA, this.obstacles.near(x, z), groundHeight)

  /** Tells the page only when something changed, because re-drawing the page is slow. */
  private reportStatus() {
    const { mode, vehicle, walker } = this
    const near = mode === 'walking' ? this.garage.within(walker.x, walker.z) : vehicle
    const status: Status = {
      mode,
      vehicle: (near ?? vehicle).kind,
      canSwitch: mode === 'walking' ? near !== null : Math.abs(vehicle.car.speed) <= GET_OUT_SPEED,
      area: areaAt(this.place.x, this.place.z).id,
      near: this.overhead.nearest,
      lesson: this.lesson,
      ride: this.ride.status,
      event: this.events.current,
      mission: this.mission.status,
    }
    const text = JSON.stringify(status)
    if (text === this.lastStatus) return
    this.lastStatus = text
    this.onStatus(status)
  }

  private showRiders() {
    for (const vehicle of this.garage.vehicles) {
      vehicle.model.rider.visible = this.mode === 'driving' && vehicle === this.vehicle
    }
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
