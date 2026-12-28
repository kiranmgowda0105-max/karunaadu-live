import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FONT } from '../signs.ts'
import type { CityKit } from '../world/kit.ts'
import type { Point } from '../world/network.ts'
import { KERB } from '../world/plan.ts'

// The statue of Nadaprabhu Kempegowda, who founded Bengaluru, and the small garden around it.
// The statue is our own design. frontend/tools/build-statue.mjs makes the files from one of the people of the game.

/** He looks south, over the road where players arrive. From the front there is open sky behind his head. */
const TURN = 0
const [GRANITE, DARK_GRANITE, PALE] = [0xc3beb4, 0x867f78, 0xd6d0c4]
const PAVED = 8.4
const STEPS = [[6.6, 0.17], [5.7, 0.17], [4.8, 0.17]]
const BED = { middle: 6.1, wide: 1.5 }
const PETALS = [0xe2653a, 0xf2c14e, 0xf2a03c, 0xfaf3e0]
/** No trees this close. Behind him it stays open further, so that he stands against the sky. */
const OPEN = 15
const OPEN_BEHIND = 46

export function buildKempegowda(kit: CityKit, x: number, z: number) {
  const [fx, fz] = [Math.sin(TURN), Math.cos(TURN)]
  /** A place to his left and in front of him, in metres. */
  const at = (left: number, ahead: number): Point => [x + fz * left + fx * ahead, z - fx * left + fz * ahead]

  // The trees of the park are planted after this. The rest of the park must stay as it was, so the
  // space that the old memorial took is still counted.
  kit.pretend(() => kit.post(x, z, 2))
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
  extras.add(makePlaque(body + 0.875, 1.3), ...makeLamps())
  const statue = new THREE.LOD()
  statue.position.y = y
  extras.add(statue)
  kit.extra(extras, x, z)
  void raiseStatue(statue, kit.high)

  // Solid from the lowest step. The outline is for people and vehicles, the middle is there to be safe.
  const half = STEPS[0][0] / 2
  const corners = [at(-half, -half), at(-half, half), at(half, half), at(half, -half)]
  kit.obstacles.push({ kind: 'circle', x, z, r: half })
  corners.forEach(([x1, z1], i) => {
    const [x2, z2] = corners[(i + 1) % 4]
    kit.obstacles.push({ kind: 'wall', x1, z1, x2, z2, height: 0.6 })
  })
  // The camera must not go through the stone block either.
  const block = [at(-1.6, -1.5), at(-1.6, 1.5), at(1.6, 1.5), at(1.6, -1.5)]
  block.forEach(([x1, z1], i) => {
    const [x2, z2] = block[(i + 1) % 4]
    kit.obstacles.push({ kind: 'wall', x1, z1, x2, z2, height: y })
  })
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
      kit.obstacles.push({ kind: 'circle', x: px, z: pz, r: BED.wide / 2 })
    }
  }
}

function makePlaque(y: number, out: number) {
  const [w, h] = [2.3, 1.15]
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
  line('ನಾಡಪ್ರಭು ಕೆಂಪೇಗೌಡ', 170, 128, 'bold')
  line('Nadaprabhu Kempegowda,', 318, 66, '600')
  line('Founder of Bengaluru', 402, 66, '600')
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
async function raiseStatue(statue: THREE.LOD, high: boolean) {
  const show = (from: THREE.Group, name: string, distance: number) => {
    const shape = (from.getObjectByName(name) as THREE.Mesh).clone()
    shape.material = BRONZE
    shape.geometry.userData.shared = true
    shape.castShadow = shape.receiveShadow = true
    statue.addLevel(shape, distance, 0.08)
    // The city has already worked out where everything is, so this late part does it by itself.
    shape.updateMatrix()
    shape.updateMatrixWorld(true)
  }
  try {
    const simple = await load('Kempegowda')
    show(simple, 'near', high ? 20 : 0)
    show(simple, 'far', high ? 65 : 38)
    if (!high) return
    // The finest version is large, so it comes after everything else.
    await new Promise((done) => setTimeout(done, 6000))
    show(await load('Kempegowda-close'), 'close', 0)
  } catch {
    // Without the network there is only the pedestal. The game goes on.
  }
}
