import * as THREE from 'three'
import { buildCity } from './city.ts'
import { ObstacleGrid } from './collisions.ts'
import { drive, VEHICLES, type DriveInput, type VehicleKind } from './driving.ts'
import { GLASS, GLOW, PAINT } from './modelBuilder.ts'
import { FollowCamera, type View } from './followCamera.ts'
import { Garage, placeToStepOut } from './garage.ts'
import { Person } from './person.ts'
import type { Vehicle } from './vehicles/index.ts'
import { RUN_SPEED, walk, type Walker } from './walking.ts'

const FOG_COLOR = 0xf3b98d
const SUN_DIRECTION = new THREE.Vector3(-0.8, 0.42, 0.5).normalize()
const STEP = 1 / 60
// India drives on the left. This looks up the main road towards the landmark.
const START = { x: -3.4, z: 142, heading: 0 }
const VIEWS: Record<VehicleKind, View> = {
  auto: { back: 6.4, up: 3, lookUp: 1.3 },
  scooter: { back: 5.2, up: 2.5, lookUp: 1.2 },
  bus: { back: 13.5, up: 6, lookUp: 2.4 },
}

const WALK_VIEW: View = { back: 3.8, up: 2.1, lookUp: 1.45 }
const GET_OUT_SPEED = 1.5

export type Controls = DriveInput & { run: boolean }
/** What the page needs to know to show the right buttons. */
export type Status = { mode: 'driving' | 'walking'; vehicle: VehicleKind; canSwitch: boolean }

/** Runs the 3D world: moves the player, draws everything and follows with the camera. */
export class CityGame {
  /** The page writes the player's buttons here. */
  readonly input: Controls = { throttle: 0, steer: 0, handbrake: false, run: false }

  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly follow = new FollowCamera()
  private readonly sun = new THREE.DirectionalLight(0xffbd80, 3.6)
  private readonly obstacles: ObstacleGrid
  private readonly container: HTMLElement
  private readonly onSpeed: (kmh: number) => void
  private readonly onStatus: (status: Status) => void
  private lastStatus = ''
  private readonly resizeWatcher: ResizeObserver
  private readonly garage = new Garage([
    { kind: 'auto', ...START },
    { kind: 'scooter', x: -8.8, z: 138, heading: 0.2 },
    { kind: 'bus', x: 5.2, z: 116, heading: Math.PI },
  ])
  /** The vehicle being driven, or the last one used. */
  private vehicle = this.garage.find('auto')
  private mode: Status['mode'] = 'driving'
  private readonly person = new Person()
  private readonly walker: Walker = { x: 0, z: 0, heading: 0, speed: 0 }
  /** Where the player was one step ago, to draw smoothly between steps. */
  private before = { ...START }
  private lastTime = 0
  private unusedTime = 0

  constructor(container: HTMLElement, onSpeed: (kmh: number) => void, onStatus: (status: Status) => void) {
    this.container = container
    this.onSpeed = onSpeed
    this.onStatus = onStatus
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    // More than 1.75 looks the same on a phone but is much slower.
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
    this.renderer.shadowMap.enabled = true
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.1
    container.append(this.renderer.domElement)

    this.scene.fog = new THREE.Fog(FOG_COLOR, 70, 400)
    this.addLight()
    this.scene.add(makeSky())
    const city = buildCity()
    this.obstacles = new ObstacleGrid(city.obstacles)
    this.scene.add(city.group)
    for (const { car, model } of this.garage.vehicles) {
      model.root.position.set(car.x, 0, car.z)
      model.root.rotation.y = car.heading
      this.scene.add(model.root)
    }
    this.scene.add(this.person.root)
    this.showRiders()

    this.resizeWatcher = new ResizeObserver(() => this.resize())
    this.resizeWatcher.observe(container)
    this.resize()
    this.renderer.setAnimationLoop((time) => this.frame(time))
    // Lets us test from the browser console. Not included in the published game.
    if (import.meta.env.DEV) Object.assign(window, { cityGame: this })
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
      const spot = placeToStepOut(this.vehicle, [...this.obstacles.near(car.x, car.z), ...this.garage.obstacles(this.vehicle)])
      if (!spot) return
      this.vehicle.moveTo(placeOf(this.vehicle)) // Stops it completely.
      Object.assign(this.walker, spot, { heading: car.heading, speed: 0 })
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

  backToStart() {
    this.teleport(START)
  }

  /** Moves the player, and the vehicle if they are in one. */
  teleport(place: Place) {
    if (this.mode === 'driving') this.vehicle.moveTo(place)
    else Object.assign(this.walker, place, { speed: 0 })
    this.before = { x: place.x, z: place.z, heading: place.heading }
    this.follow.snap(place.heading)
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

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.resizeWatcher.disconnect()
    freeMemory(this.scene)
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private frame(time: number) {
    // After switching tabs a lot of time has passed. Never catch up more than 0.1 seconds.
    const dt = Math.min(0.1, (time - this.lastTime) / 1000)
    this.lastTime = time

    // Physics always moves in equal steps, so slow phones and fast laptops behave the same.
    this.unusedTime += dt
    while (this.unusedTime >= STEP) {
      this.step()
      this.unusedTime -= STEP
    }
    this.draw(dt, this.unusedTime / STEP)
  }

  private step() {
    if (this.mode === 'driving') {
      const { car, kind } = this.vehicle
      this.before = placeOf(this.vehicle)
      const solid = [...this.obstacles.near(car.x, car.z), ...this.garage.obstacles(this.vehicle)]
      drive(car, this.input, VEHICLES[kind], solid, STEP)
    } else {
      const { walker, input } = this
      this.before = placeOf({ car: walker })
      const solid = [...this.obstacles.near(walker.x, walker.z), ...this.garage.obstacles()]
      const wish = { forward: input.throttle, right: -input.steer, run: input.run }
      walk(walker, wish, this.follow.yaw, solid, STEP)
    }
  }

  /** share is how far we are between the last step and the next one, from 0 to 1. */
  private draw(dt: number, share: number) {
    const driving = this.mode === 'driving'
    const now = driving ? this.vehicle.car : this.walker
    const at = {
      x: THREE.MathUtils.lerp(this.before.x, now.x, share),
      z: THREE.MathUtils.lerp(this.before.z, now.z, share),
      heading: THREE.MathUtils.lerp(this.before.heading, now.heading, share),
    }
    if (driving) this.vehicle.draw(at, 0, dt)
    else this.person.draw(at.x, 0, at.z, at.heading, now.speed, dt)

    const { kind } = this.vehicle
    const view = driving ? VIEWS[kind] : WALK_VIEW
    const speedShare = Math.abs(now.speed) / (driving ? VEHICLES[kind].topSpeed : RUN_SPEED * 3)
    const target = driving ? this.vehicle.model.root : this.person.root
    this.follow.update(target.position, at.heading, view, speedShare, driving, this.obstacles.near(at.x, at.z), dt)
    this.moveSun(at)
    this.onSpeed(Math.round(Math.abs(now.speed) * 3.6))
    this.reportStatus()
    this.renderer.render(this.scene, this.follow.camera)
  }

  /** Tells the page only when something changed, because re-drawing the page is slow. */
  private reportStatus() {
    const { mode, vehicle, walker } = this
    const near = mode === 'walking' ? this.garage.within(walker.x, walker.z) : vehicle
    const status: Status = {
      mode,
      vehicle: (near ?? vehicle).kind,
      canSwitch: mode === 'walking' ? near !== null : Math.abs(vehicle.car.speed) <= GET_OUT_SPEED,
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
    this.scene.add(new THREE.HemisphereLight(0xe6d6ff, 0xc79a72, 2.6))
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.normalBias = 0.12
    this.sun.shadow.bias = -0.0015
    const view = this.sun.shadow.camera
    view.left = view.bottom = -75
    view.right = view.top = 75
    view.far = 320
    this.scene.add(this.sun, this.sun.target)
  }

  /** Shadows are only drawn near the player, so the sun moves along. Whole steps stop them flickering. */
  private moveSun(at: { x: number; z: number; heading: number }) {
    const x = Math.round((at.x - Math.sin(at.heading) * 30) / 5) * 5
    const z = Math.round((at.z - Math.cos(at.heading) * 30) / 5) * 5
    this.sun.target.position.set(x, 0, z)
    this.sun.position.copy(SUN_DIRECTION).multiplyScalar(160).add(this.sun.target.position)
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.container
    if (!width || !height) return
    this.renderer.setSize(width, height)
    this.follow.camera.aspect = width / height
    this.follow.camera.fov = width < height ? 74 : 58 // A tall phone screen needs a wider view.
    this.follow.camera.updateProjectionMatrix()
  }
}

type Place = { x: number; z: number; heading: number }

function placeOf({ car }: Pick<Vehicle, 'car'> | { car: Walker }): Place {
  return { x: car.x, z: car.z, heading: car.heading }
}

/** A big ball around the city, coloured like a sunset, with a soft sun. */
function makeSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { sun: { value: SUN_DIRECTION } },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 sun;
      varying vec3 direction;
      void main() {
        vec3 d = normalize(direction);
        float up = max(d.y, 0.0);
        vec3 color = mix(vec3(0.96, 0.70, 0.50), vec3(0.93, 0.52, 0.47), smoothstep(0.0, 0.16, up));
        color = mix(color, vec3(0.52, 0.40, 0.62), smoothstep(0.12, 0.42, up));
        color = mix(color, vec3(0.24, 0.26, 0.50), smoothstep(0.38, 0.95, up));
        float near = max(dot(d, normalize(sun)), 0.0);
        color += vec3(1.0, 0.55, 0.22) * pow(near, 10.0) * 0.45;
        color = mix(color, vec3(1.0, 0.92, 0.72), smoothstep(0.9965, 0.9975, near));
        gl_FragColor = vec4(color, 1.0);
      }`,
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), material)
  sky.position.z = 60
  return sky
}

const SHARED = new Set<THREE.Material>([PAINT, GLOW, GLASS])

/** The graphics card doesn't clean up by itself. */
function freeMemory(root: THREE.Object3D) {
  root.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return
    part.geometry.dispose()
    if (part instanceof THREE.InstancedMesh) part.dispose()
    const materials: THREE.Material[] = Array.isArray(part.material) ? part.material : [part.material]
    for (const material of materials) {
      if (material instanceof THREE.MeshBasicMaterial) material.map?.dispose()
      if (!SHARED.has(material)) material.dispose()
    }
  })
}
