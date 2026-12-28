import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { VEHICLES, type VehicleKind } from '../driving.ts'

// The vehicles are modelled in Blender (tools/blender/vehicles.py) and come in one file.
// Every shape is made at once, but empty. It is filled when the file arrives, so nothing has to wait for it.

/** The same vehicle in three versions: close by, further away, and very simple. */
type Detail = 'near' | 'far' | 'tiny'
/** A part of the file, such as 'body'. Wheels are also moved to their place. The ones on the left look the other way. */
export type Piece = string | { part: string; x: number; y?: number; z?: number; left: boolean }

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
type Parts = Map<string, THREE.BufferGeometry>
const files = new Map<string, Promise<Parts>>()

/** All parts of a file that Blender made: the vehicles, or the things of the rally (tools/blender/culture.py). It is loaded once. */
export function partsIn(name: 'vehicles' | 'culture') {
  let file = files.get(name)
  if (!file) files.set(name, (file = loadParts(name)))
  return file
}

async function loadParts(name: string, tries = 3): Promise<Parts> {
  try {
    const { scene } = await loader.loadAsync(`/models/${name}.glb`)
    const parts = new Map<string, THREE.BufferGeometry>()
    scene.traverse((part) => {
      if (part instanceof THREE.Mesh) parts.set((part.userData.name as string | undefined) ?? part.name, unpacked(part.geometry as THREE.BufferGeometry))
    })
    return parts
  } catch (problem) {
    if (tries <= 1) throw problem
    await new Promise((done) => setTimeout(done, 1500))
    return loadParts(name, tries - 1)
  }
}

/** The file stores millimetres as whole numbers, which is small. Here they become metres again. */
function unpacked(packed: THREE.BufferGeometry) {
  const plain = new THREE.BufferGeometry().setIndex(packed.index)
  const lane = (name: string, width: number, list: Float32Array | Uint8Array, scale = 1) => {
    const from = packed.getAttribute(name)
    for (let i = 0; i < from.count; i++) for (let k = 0; k < width; k++) list[i * width + k] = from.getComponent(i, k) * scale
    plain.setAttribute(name, new THREE.BufferAttribute(list, width, list instanceof Uint8Array))
  }
  const { count } = packed.getAttribute('position')
  lane('position', 3, new Float32Array(count * 3), 0.001)
  lane('normal', 3, new Float32Array(count * 3))
  lane('_paint', 4, new Uint8Array(count * 4), 255)
  lane('_finish', 4, new Uint8Array(count * 4), 255)
  return plain
}

/** Joins some parts of a vehicle into one shape, because one shape is one job for the graphics card. */
function joined(parts: Map<string, THREE.BufferGeometry>, kind: VehicleKind, detail: Detail, pieces: Piece[]) {
  const list = pieces.flatMap((piece) => {
    const { part, x, y = 0, z = 0, left } = typeof piece === 'string' ? { part: piece, x: 0, left: false } : piece
    const shape = parts.get(`${kind}:${part}:${detail}`)
    if (!shape) return []
    const copy = shape.clone()
    if (left) copy.rotateY(Math.PI)
    return [copy.translate(x, y, z)]
  })
  return mergeGeometries(list)
}

/** Better a plain box than nothing, when the file can't be loaded. */
function boxFor(kind: VehicleKind) {
  const { bumpers, halfWidth, height } = VEHICLES[kind]
  const box = new THREE.BoxGeometry(halfWidth * 1.8, height * 0.7, (bumpers[0] + halfWidth) * 1.9).translate(0, height * 0.5, 0)
  box.deleteAttribute('uv')
  const { count } = box.getAttribute('position')
  const four = (values: number[]) => new THREE.BufferAttribute(new Uint8Array(count * 4).map((_, i) => values[i % 4]), 4, true)
  box.setAttribute('_paint', four([90, 120, 140, 0]))
  box.setAttribute('_finish', four([140, 0, 255, 0]))
  return box
}

const shapes = new Map<string, THREE.BufferGeometry>()

function shapeOf(kind: VehicleKind, detail: Detail, pieces: Piece[], change: (made: THREE.BufferGeometry) => THREE.BufferGeometry = (made) => made, extra = '') {
  const key = `${kind} ${detail} ${JSON.stringify(pieces)} ${extra}`
  let shape = shapes.get(key)
  if (shape) return shape
  const empty = (shape = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]))
  empty.userData.shared = true // The next game uses it again.
  // Known from the start, because the camera decides with it what is in the picture.
  const { bumpers, height } = VEHICLES[kind]
  empty.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height / 2, 0), bumpers[0] + height)
  shapes.set(key, empty)
  partsIn('vehicles').catch((problem) => {
    if (detail === 'near' && pieces.includes('body')) console.warn('The vehicles could not be loaded.', problem)
    return null
  }).then((parts) => {
    const made = parts ? joined(parts, kind, detail, pieces) : pieces.includes('body') ? boxFor(kind) : null
    if (!made) return
    const done = change(made)
    for (const [name, lane] of Object.entries(done.attributes)) empty.setAttribute(name, lane)
    empty.setIndex(done.index)
  })
  return shape
}

const skins = new Map<number, THREE.MeshStandardMaterial>()

/** One material for paint, chrome, rubber and lamps. Every corner of the shape says what it is made of. */
export function skinOf(color: number) {
  let skin = skins.get(color)
  if (skin) return skin
  skin = new THREE.MeshStandardMaterial({ color, envMapIntensity: 0.8 })
  skin.userData.shared = true
  skin.customProgramCacheKey = () => 'vehicle'
  skin.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 _paint;\nattribute vec4 _finish;\nvarying vec4 vPaint;\nvarying vec4 vFinish;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint = vec4(pow(_paint.rgb, vec3(2.2)), _paint.a);\nvFinish = _finish;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vPaint;\nvarying vec4 vFinish;')
      // The fourth number says where the colour of this vehicle goes.
      .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vPaint.rgb, diffuseColor.rgb, vFinish.a);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.r;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.g;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vPaint.rgb * vPaint.a * 0.6;')
      // Gaps and undersides are darker. Blender measured how much sky each corner sees.
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vFinish.b;\nreflectedLight.indirectSpecular *= vFinish.b * vFinish.b;\nreflectedLight.directDiffuse *= 0.4 + 0.6 * vFinish.b;')
  }
  skins.set(color, skin)
  return skin
}

/** The full model is drawn up to this many metres. */
let nearReach = 22
export function setVehicleDetail(high: boolean) {
  nearReach = high ? 22 : 9
}

/** Some parts of a vehicle as one thing, which gets simpler when it is further away. */
export function drawn(kind: VehicleKind, pieces: Piece[], color: number) {
  const thing = new THREE.LOD()
  for (const [detail, from] of [['near', 0], ['far', nearReach], ['tiny', nearReach * 3.2]] as const) {
    const mesh = new THREE.Mesh(shapeOf(kind, detail, pieces), skinOf(color))
    mesh.castShadow = mesh.receiveShadow = true
    thing.addLevel(mesh, from, 0.05)
  }
  return thing
}

/** Glass or a lamp: a shape with an ordinary material. */
export const simplePart = (kind: VehicleKind, piece: string, material: THREE.Material) => new THREE.Mesh(shapeOf(kind, 'far', [piece]), material)

/** The simplest version, with its colour in the shape. It is repeated hundreds of times at the kerbs. */
export function kerbShape(kind: VehicleKind, color: number, pieces: Piece[], lean: number) {
  const paint = new THREE.Color(color)
  return shapeOf(kind, 'tiny', pieces, (made) => {
    const [from, finish] = [made.getAttribute('_paint'), made.getAttribute('_finish')]
    const colors = new Float32Array(from.count * 3)
    const one = new THREE.Color()
    for (let i = 0; i < from.count; i++) {
      if (finish.getW(i) > 0.5) one.copy(paint)
      else one.setRGB(from.getX(i), from.getY(i), from.getZ(i), THREE.SRGBColorSpace)
      one.multiplyScalar(0.35 + 0.65 * finish.getZ(i)).toArray(colors, i * 3)
    }
    made.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return made.deleteAttribute('_paint').deleteAttribute('_finish').rotateZ(lean)
  }, `kerb ${color}`)
}
