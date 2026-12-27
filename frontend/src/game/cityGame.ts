import * as THREE from 'three'
import { buildCity } from './city.ts'
import { drive, VEHICLES, type Car, type DriveInput, type VehicleKind } from './driving.ts'
import { makeVehicle, type VehicleModel } from './vehicles.ts'

const FOG_COLOR = 0xf3b98d
const SUN_DIRECTION = new THREE.Vector3(-0.8, 0.42, 0.5).normalize()
const STEP = 1 / 60
// India drives on the left. This looks up the main road towards the landmark.
const START: Car = { x: -3.4, z: 142, heading: 0, speed: 0, steer: 0 }
const CAMERA: Record<VehicleKind, { back: number; up: number }> = {
  auto: { back: 7.5, up: 3.6 },
  scooter: { back: 6, up: 3 },
  bus: { back: 15, up: 6.8 },
}

/** Runs the 3D world: draws it, moves the vehicle and follows it with the camera. */
export class CityGame {
  /** The page writes the player's buttons here. */
  readonly input: DriveInput = { throttle: 0, steer: 0, handbrake: false }
  readonly car: Car = { ...START }

  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(58, 1, 0.3, 900)
  private readonly sun = new THREE.DirectionalLight(0xffbd80, 3.6)
  private readonly obstacles
  private readonly container: HTMLElement
  private readonly onSpeed: (kmh: number) => void
  private readonly resizeWatcher: ResizeObserver
  private kind: VehicleKind = 'auto'
  private model: VehicleModel
  private lastTime = 0
  private unusedTime = 0

  constructor(container: HTMLElement, onSpeed: (kmh: number) => void) {
    this.container = container
    this.onSpeed = onSpeed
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
    this.obstacles = city.obstacles
    this.scene.add(city.group)
    this.model = makeVehicle(this.kind)
    this.scene.add(this.model.root)

    this.resizeWatcher = new ResizeObserver(() => this.resize())
    this.resizeWatcher.observe(container)
    this.resize()
    this.followWithCamera(1)
    this.renderer.setAnimationLoop((time) => this.frame(time))
  }

  setVehicle(kind: VehicleKind) {
    if (kind === this.kind) return
    this.scene.remove(this.model.root)
    freeMemory(this.model.root)
    this.kind = kind
    this.model = makeVehicle(kind)
    this.scene.add(this.model.root)
    this.car.speed = 0
  }

  backToStart() {
    Object.assign(this.car, START)
    this.followWithCamera(1)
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

    // Drive in equal small steps, so slow phones and fast laptops behave the same.
    this.unusedTime += dt
    while (this.unusedTime >= STEP) {
      drive(this.car, this.input, VEHICLES[this.kind], this.obstacles, STEP)
      this.unusedTime -= STEP
    }
    this.moveModel(dt)
    this.followWithCamera(1 - Math.exp(-5 * dt))
    this.moveSun()
    this.onSpeed(Math.round(Math.abs(this.car.speed) * 3.6))
    this.renderer.render(this.scene, this.camera)
  }

  private moveModel(dt: number) {
    const { car, model } = this
    model.root.position.set(car.x, 0, car.z)
    model.root.rotation.y = car.heading
    for (const wheel of model.wheels) wheel.rotation.x -= (car.speed * dt) / 0.3
    for (const holder of model.front) holder.rotation.y = car.steer * 0.45
    // A scooter leans into a turn. An auto and a bus roll the other way a little.
    const lean = car.steer * (car.speed / VEHICLES[this.kind].topSpeed)
    model.body.rotation.z = lean * (this.kind === 'scooter' ? 0.42 : -0.05)
  }

  private followWithCamera(amount: number) {
    const { back, up } = CAMERA[this.kind]
    const { x, z, heading } = this.car
    const behind = new THREE.Vector3(x + Math.sin(heading) * back, up, z + Math.cos(heading) * back)
    this.camera.position.lerp(behind, amount)
    this.camera.lookAt(x - Math.sin(heading) * 5, up * 0.45, z - Math.cos(heading) * 5)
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
  private moveSun() {
    const x = Math.round((this.car.x - Math.sin(this.car.heading) * 30) / 5) * 5
    const z = Math.round((this.car.z - Math.cos(this.car.heading) * 30) / 5) * 5
    this.sun.target.position.set(x, 0, z)
    this.sun.position.copy(SUN_DIRECTION).multiplyScalar(160).add(this.sun.target.position)
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.container
    if (!width || !height) return
    this.renderer.setSize(width, height)
    this.camera.aspect = width / height
    this.camera.fov = width < height ? 74 : 58 // A tall phone screen needs a wider view.
    this.camera.updateProjectionMatrix()
  }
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

/** The graphics card doesn't clean up by itself. */
function freeMemory(root: THREE.Object3D) {
  root.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return
    part.geometry.dispose()
    if (part instanceof THREE.InstancedMesh) part.dispose()
    const materials: THREE.Material[] = Array.isArray(part.material) ? part.material : [part.material]
    for (const material of materials) {
      if (material instanceof THREE.MeshBasicMaterial) material.map?.dispose()
      material.dispose()
    }
  })
}
