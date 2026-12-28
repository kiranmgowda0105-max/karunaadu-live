import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FONT } from '../signs.ts'
import type { CityKit } from '../world/kit.ts'
import { roadGap, type Point } from '../world/network.ts'
import { KERB } from '../world/plan.ts'

// The statues of the city: a figure on a pedestal with a name plate, and a paved circle around it.
// All figures are our own designs. frontend/tools/build-statue.mjs makes the files from people of the game.

type Who = { file: string; lines: [string, ...string[]]; stone?: boolean }
const STATUES: [RegExp, Who][] = [
  [/Kempegowda/, { file: 'Kempegowda', lines: ['ನಾಡಪ್ರಭು ಕೆಂಪೇಗೌಡ', 'Nadaprabhu Kempegowda,', 'Founder of Bengaluru'] }],
  [/Ambedkar/, { file: 'Ambedkar', lines: ['ಡಾ. ಬಿ.ಆರ್. ಅಂಬೇಡ್ಕರ್', 'Dr. B.R. Ambedkar'] }],
  [/Gandhi/, { file: 'Gandhi', lines: ['ಮಹಾತ್ಮ ಗಾಂಧಿ', 'Mahatma Gandhi'] }],
  [/Basaveshwara/, { file: 'Basaveshwara', lines: ['ಬಸವೇಶ್ವರ', 'Basaveshwara'], stone: true }],
  [/Nehru/, { file: 'Nehru', lines: ['ಜವಾಹರಲಾಲ್ ನೆಹರು', 'Jawaharlal Nehru'] }],
  [/Bose/, { file: 'Bose', lines: ['ಸುಭಾಷ್ ಚಂದ್ರ ಬೋಸ್', 'Subhash Chandra Bose'] }],
  [/Bhuvaneshwari/, { file: 'Bhuvaneshwari', lines: ['ಭುವನೇಶ್ವರಿ', 'Bhuvaneshwari'], stone: true }],
  [/Vivekananda/, { file: 'Vivekananda', lines: ['ಸ್ವಾಮಿ ವಿವೇಕಾನಂದ', 'Swami Vivekananda'] }],
]

/** Kempegowda looks south, over the road where players arrive. From the front there is open sky behind his head. */
const TURN = 0
const [GRANITE, DARK_GRANITE, PALE] = [0xc3beb4, 0x867f78, 0xd6d0c4]
const PAVED = 8.4
const STEPS = [[6.6, 0.17], [5.7, 0.17], [4.8, 0.17]]
const BED = { middle: 6.1, wide: 1.5 }
const PETALS = [0xe2653a, 0xf2c14e, 0xf2a03c, 0xfaf3e0]
/** No trees this close. Behind him it stays open further, so that he stands against the sky. */
const OPEN = 15
const OPEN_BEHIND = 46

/** Puts the right statue at a memorial of the map. */
export function buildStatue(kit: CityKit, x: number, z: number, name: string) {
  const who = STATUES.find(([match]) => match.test(name))?.[1]
  if (!who) return
  if (who.file === 'Kempegowda') return buildKempegowda(kit, x, z, who)
  if (roadGap(x, z) < 2 || kit.blocked(x, z, 2)) return
  // The paved circle is as large as the place allows, and the figure looks at the closest road.
  let paved = 5.6
  while (paved > 2.4 && (roadGap(x, z) < paved + 0.3 || kit.blocked(x, z, paved))) paved -= 0.2
  let turn = 0
  for (let i = 1; i < 16; i++) {
    const look = (a: number) => roadGap(x + Math.sin(a) * 4, z + Math.cos(a) * 4)
    if (look((i * Math.PI) / 8) < look(turn)) turn = (i * Math.PI) / 8
  }
  kit.claim('statue', x, z, paved)
  kit.clearings.push((px, pz) => Math.hypot(px - x, pz - z) < paved + 4)
  kit.add('plain', 'disc', x, 0, z, paved * 2 + 0.5, KERB + 0.03, paved * 2 + 0.5, DARK_GRANITE)
  kit.add('paving', 'disc', x, 0, z, paved * 2, KERB + 0.05, paved * 2, 0xf4ece0)
  let y = KERB
  const slab = (w: number, h: number, color: number) => {
    kit.add('plain', 'box', x, y, z, w, h, w, color, turn)
    y += h
  }
  const [stone, dark] = who.stone ? [PALE, 0xa39885] : [GRANITE, DARK_GRANITE]
  slab(Math.min(4, paved * 1.3), 0.17, GRANITE)
  slab(Math.min(3.3, paved * 1.15), 0.17, GRANITE)
  slab(2.5, 0.26, stone)
  const body = y
  slab(2.1, 1.35, dark)
  slab(2.25, 0.1, stone)
  slab(2.5, 0.18, stone)
  // Four round flower beds, where there is room for them.
  if (paved > 4.6) for (let i = 0; i < 4; i++) {
    const a = turn + Math.PI / 4 + (i * Math.PI) / 2
    const [px, pz] = [x + Math.sin(a) * (paved - 1.15), z + Math.cos(a) * (paved - 1.15)]
    kit.add('plain', 'cylinder', px, KERB, pz, 1.7, 0.34, 1.7, GRANITE)
    kit.add('grass', 'cylinder', px, KERB, pz, 1.45, 0.38, 1.45, 0x9fbf78)
    for (let k = 0; k < 4; k++) kit.add('leaves', 'ball', px + Math.sin(k * 1.57) * 0.36, KERB + 0.26, pz + Math.cos(k * 1.57) * 0.36, 0.72, 0.42, 0.72, k % 2 ? 0x6f9a52 : PETALS[i])
  }
  const extras = new THREE.Group()
  extras.position.set(x, 0, z)
  extras.rotation.y = turn
  const plaque = makePlaque(body + 0.675, 1.05, 1.75, who.lines)
  extras.add(plaque)
  const statue = new THREE.LOD()
  statue.position.y = y
  statue.scale.setScalar(0.76)
  extras.add(statue)
  kit.extra(extras, x, z)
  // The figure is downloaded when somebody comes near, also when the plate itself is not in the picture.
  plaque.frustumCulled = false
  plaque.onBeforeRender = () => {
    plaque.onBeforeRender = () => {}
    plaque.frustumCulled = true
    void raiseStatue(statue, kit.high, who)
  }
}

function buildKempegowda(kit: CityKit, x: number, z: number, who: Who) {
  const [fx, fz] = [Math.sin(TURN), Math.cos(TURN)]
  kit.claim('statue', x, z, PAVED)

  kit.clearings.push((px, pz) => {
    const ahead = (px - x) * fx + (pz - z) * fz
    const side = Math.abs((px - x) * fz - (pz - z) * fx)
    return Math.hypot(px - x, pz - z) < OPEN || (ahead < 0 && ahead > -OPEN_BEHIND && side < 6 - ahead * 0.4)
  })

  kit.add('plain', 'disc', x, 0, z, PAVED * 2 + 0.7, KERB + 0.03, PAVED * 2 + 0.7, DARK_GRANITE)
  kit.add('paving', 'disc', x, 0, z, PAVED * 2, KERB + 0.05, PAVED * 2, 0xf4ece0)

  let y = KERB
  const slab = (w: number, h: number, d: number, color: number) => {
    kit.add('plain', 'box', x, y, z, w, h, d, color, TURN)
    y += h
  }
  for (const [w, h] of STEPS) slab(w, h, w, GRANITE)
  slab(3.5, 0.3, 3.2, PALE)
  slab(3.2, 0.12, 2.9, DARK_GRANITE)
  const body = y
  slab(2.9, 1.75, 2.6, DARK_GRANITE)
  slab(3.1, 0.12, 2.8, GRANITE)
  slab(3.4, 0.22, 3.1, PALE)

  flowerRing(kit, x, z)

  const extras = new THREE.Group()
  extras.position.set(x, 0, z)
  extras.rotation.y = TURN
  extras.add(makePlaque(body + 0.875, 1.3, 2.3, who.lines), ...makeLamps())
  const statue = new THREE.LOD()
  statue.position.y = y
  extras.add(statue)
  kit.extra(extras, x, z)
  void raiseStatue(statue, kit.high, who)
}

/** Four low curved flower beds, with a path between them in front, behind and at the sides. */
function flowerRing(kit: CityKit, x: number, z: number) {
  const PARTS = 8
  const reach = 0.62 // Half the length of a bed, as an angle.
  const step = (reach * 2) / PARTS
  for (let bed = 0; bed < 4; bed++) {
    const middle = TURN + Math.PI / 4 + (bed * Math.PI) / 2
    for (let i = 0; i < PARTS; i++) {
      const a = middle - reach + (i + 0.5) * step
      const spot = (r: number): Point => [x + Math.sin(a) * r, z + Math.cos(a) * r]
      const [px, pz] = spot(BED.middle)
      const long = 2 * (BED.middle + BED.wide / 2) * Math.tan(step / 2)
      const end = i === 0 || i === PARTS - 1 ? 0.12 : 0
      kit.add('plain', 'box', px, KERB, pz, long, 0.26, BED.wide, GRANITE, a)
      kit.add('grass', 'box', px, KERB, pz, long - end * 2, 0.29, BED.wide - 0.34, 0x9fbf78, a)
      ;[-0.3, 0.3].forEach((out, row) => {
        const [qx, qz] = spot(BED.middle + out)
        kit.add('leaves', 'ball', qx, KERB + 0.16, qz, 0.96, 0.42, 0.96, (i + row) % 3 === 2 ? 0x6f9a52 : PETALS[(bed + row) % 4], a)
      })
    }
  }
}

function makePlaque(y: number, out: number, w: number, [kannada, ...english]: string[]) {
  const h = w / 2
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#2f2016'
  pen.fillRect(0, 0, 1024, 512)
  pen.strokeStyle = '#a98352'
  pen.lineWidth = 10
  pen.strokeRect(26, 26, 972, 460)
  pen.fillStyle = '#f0d9a8'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  const line = (text: string, middle: number, size: number, weight: string) => {
    pen.font = `${weight} ${size}px ${FONT}`
    const width = pen.measureText(text).width
    if (width > 890) pen.font = `${weight} ${(size * 890) / width}px ${FONT}`
    pen.fillText(text, 512, middle)
  }
  line(kannada, english.length > 1 ? 170 : 200, 128, 'bold')
  english.forEach((text, i) => line(text, (english.length > 1 ? 318 : 360) + i * 84, english.length > 1 ? 66 : 80, '600'))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  // It shines a little by itself, so it can be read in the shade too.
  const paint = new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.3 })
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.07), paint)
  const uv = plaque.geometry.getAttribute('uv')
  // Only the front shows the writing. The thin sides are plain.
  for (let i = 0; i < uv.count; i++) if (Math.floor(i / 4) !== 4) uv.setXY(i, 0.005, 0.005)
  plaque.position.set(0, y, out + 0.03)
  plaque.receiveShadow = true
  return plaque
}

const LAMP_GLOW = new THREE.Color(1, 0.72, 0.4)

/** Aged bronze. The brown, the light edges and the green in the folds are painted on every point of the shape. */
const BRONZE = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.44 })
BRONZE.userData.shared = true
// The four lamps are not real lights, because every real light makes the whole city slower to draw.
// Their warm shine from below is worked out here, for the statue only.
BRONZE.onBeforeCompile = (shader) => {
  shader.uniforms.lampGlow = { value: LAMP_GLOW }
  shader.vertexShader = 'varying float vLamp;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    {
      vec3 up = normalize(mat3(modelMatrix) * normal);
      float high = (modelMatrix * vec4(position, 1.0)).y;
      vLamp = max(0.0, 0.35 - up.y) * exp(-max(0.0, high - 3.0) * 0.38);
    }`)
  shader.fragmentShader = 'varying float vLamp;\nuniform vec3 lampGlow;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    totalEmissiveRadiance += diffuseColor.rgb * lampGlow * vLamp;`)
}
BRONZE.customProgramCacheKey = () => 'bronze'
/** Light granite. Its colours are painted on every point too. */
const STONE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
STONE.userData.shared = true

/** Four small lamps on the steps, turned up towards him. */
function makeLamps() {
  const cases: THREE.BufferGeometry[] = []
  const lenses: THREE.BufferGeometry[] = []
  const top = KERB + STEPS[0][1]
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const place = new THREE.Matrix4()
      .makeTranslation(sx * 3.07, top + 0.17, sz * 3.07)
      .multiply(new THREE.Matrix4().makeRotationY(Math.atan2(-sx, -sz)))
      .multiply(new THREE.Matrix4().makeRotationX(0.42))
    const holder = new THREE.CylinderGeometry(0.13, 0.1, 0.24, 14)
    const colors = new Float32Array(holder.getAttribute('position').count * 3)
    for (let i = 0; i < colors.length; i += 3) colors.set([0.07, 0.045, 0.03], i)
    holder.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    cases.push(holder.applyMatrix4(place))
    lenses.push(new THREE.CircleGeometry(0.105, 14).rotateX(-Math.PI / 2).translate(0, 0.123, 0).applyMatrix4(place))
  }
  const holders = new THREE.Mesh(mergeGeometries(cases), BRONZE)
  holders.castShadow = true
  return [holders, new THREE.Mesh(mergeGeometries(lenses), new THREE.MeshBasicMaterial({ color: 0xffe2ab }))]
}

const files = new GLTFLoader()
const loaded = new Map<string, Promise<THREE.Group>>()
function load(name: string) {
  let file = loaded.get(name)
  if (!file) {
    file = files.loadAsync(`/models/${name}.glb`).then((found) => found.scene)
    loaded.set(name, file)
    file.catch(() => loaded.delete(name)) // Try again next time.
  }
  return file
}

/** Puts the statue on its pedestal. The further away you are, the simpler the shape that is drawn. */
async function raiseStatue(statue: THREE.LOD, high: boolean, { file, stone }: Who) {
  const show = (from: THREE.Group, name: string, distance: number) => {
    const shape = (from.getObjectByName(name) as THREE.Mesh).clone()
    shape.material = stone ? STONE : BRONZE
    shape.geometry.userData.shared = true
    shape.castShadow = shape.receiveShadow = true
    statue.addLevel(shape, distance, 0.08)
    // The city has already worked out where everything is, so this late part does it by itself.
    shape.updateMatrix()
    shape.updateMatrixWorld(true)
  }
  try {
    const simple = await load(file)
    show(simple, 'near', high ? 20 : 0)
    show(simple, 'far', high ? 65 : 38)
    if (!high) return
    // The finest version is large, so it comes after everything else.
    await new Promise((done) => setTimeout(done, 6000))
    show(await load(`${file}-close`), 'close', 0)
  } catch {
    // Without the network there is only the pedestal. The game goes on.
  }
}
