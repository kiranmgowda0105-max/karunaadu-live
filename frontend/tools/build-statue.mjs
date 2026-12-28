// Makes a statue: one still shape in three versions, for close by, near and far away.
//
//   npm install --no-save meshoptimizer
//   node tools/build-statue.mjs kempegowda Male_Adult_15.fbx [output folder] [detail in cm]
//
// The other names are in statue-people.mjs. Some of them stand on a person from public/models, and need no file.
//
// Male_Adult_15 is one of the people of the game. It comes from Microsoft Rocketbox (MIT licence, see CREDITS.md):
// https://github.com/microsoft/Microsoft-Rocketbox/tree/master/Assets/Avatars/Adults/Male_Adult_15/Export
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import * as THREE from 'three'
import { poseBody } from './statue-pose.mjs'
import { PEOPLE } from './statue-people.mjs'
import { BASE, kempegowda, measureSkin, noise, SKINS } from './statue-shape.mjs'

const [who, given, folder = 'public/models', detail = '0.32'] = isMainThread ? process.argv.slice(2) : workerData.args
const person = who === 'kempegowda' ? { pose: undefined, sculpt: kempegowda } : PEOPLE[who]
const file = person.body ? `public/models/${person.body}.glb` : given
const NAME = who[0].toUpperCase() + who.slice(1)
const output = `${folder}/${NAME}.glb`
const STEP = Number(detail)
const SIDE = person.side ?? 48
const LOW = [-SIDE, BASE - 2, -44]
const SIZE = [SIDE * 2, 208, 82].map((v) => Math.ceil(v / STEP / 4) * 4 + 1)
/** From his shoes to the top of the turban is 5 metres. */
const METRES = 5 / 193
const TRIANGLES = who === 'kempegowda' ? { close: 45000, near: 12000, far: 3500 } : { close: 36000, near: 10000, far: 2600 }

const openBody = async () => Object.assign(await poseBody(file, person.pose), { gaps: person.gaps })
const started = performance.now()
const say = (text) => console.log(`${((performance.now() - started) / 1000).toFixed(1)} s  ${text}`)

const [nx, ny, nz] = SIZE
const at = (i, j, k) => i + nx * (j + ny * k)
const place = (i, j, k) => [LOW[0] + i * STEP, LOW[1] + j * STEP, LOW[2] + k * STEP]
const B = 4

// 1. Measure the distance everywhere near the surface. Far from it a rough look is enough.
// This is most of the work, so several helpers do it together.
if (!isMainThread) {
  const body = await openBody()
  const field = new Float32Array(workerData.field)
  let distance
  parentPort.on('message', ({ skin, memory, k }) => {
    if (skin) return parentPort.postMessage({ skin, values: measureSkin(body, skin).values.buffer })
    distance ??= person.sculpt(body, memory)
    const reach = STEP * B * 1.9 + 1.6
    for (let j = 0; j < ny - 1; j += B) for (let i = 0; i < nx - 1; i += B) {
      const middle = distance(...place(i + B / 2, j + B / 2, k + B / 2))
      const near = Math.abs(middle) < reach
      for (let c = 0; c < B; c++) for (let b = 0; b < B; b++) for (let a = 0; a < B; a++) field[at(i + a, j + b, k + c)] = near ? distance(...place(i + a, j + b, k + c)) : middle
    }
    parentPort.postMessage({})
  })
  await new Promise(() => {})
}

const field = new Float32Array(new SharedArrayBuffer(nx * ny * nz * 4))
const helpers = Array.from({ length: Math.max(1, Math.min(Number(process.env.STATUE_HELPERS ?? 8), availableParallelism() - 2)) }, () => new Worker(new URL(import.meta.url), { workerData: { args: [who, given, folder, detail], field: field.buffer } }))
/** Gives every helper a new job as soon as it has finished one. */
const share = async (jobs) => {
  const answers = []
  await Promise.all(helpers.map(async (helper) => {
    while (jobs.length) {
      helper.postMessage(jobs.shift())
      answers.push(await new Promise((done, fail) => helper.once('message', done).once('error', fail)))
    }
  }))
  return answers
}
// Measuring the body takes long. With STATUE_CACHE set to a folder, a pose is measured only once.
const memory = {}
const cache = process.env.STATUE_CACHE
if (cache) {
  const { points } = await openBody()
  const key = createHash('sha1').update(JSON.stringify(points.map((p) => p.toArray().map((v) => v.toFixed(2))))).digest('hex').slice(0, 12)
  const pathOf = (skin) => `${cache}/${key}-${skin}.bin`
  for (const skin of SKINS) if (existsSync(pathOf(skin))) {
    const bytes = readFileSync(pathOf(skin))
    memory[skin] = new SharedArrayBuffer(bytes.length)
    new Uint8Array(memory[skin]).set(bytes)
  }
  for (const { skin, values } of await share(SKINS.filter((skin) => !memory[skin]).reverse().map((skin) => ({ skin })))) {
    memory[skin] = values
    writeFileSync(pathOf(skin), new Uint8Array(values))
  }
} else for (const { skin, values } of await share([...SKINS].reverse().map((skin) => ({ skin })))) memory[skin] = values
say('body measured')
await share(Array.from({ length: (nz - 1) / B }, (_, k) => ({ memory, k: k * B })))
helpers.forEach((helper) => helper.terminate())
for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (i === nx - 1 || j === ny - 1 || k === nz - 1) field[at(i, j, k)] = 5
say('distances measured')

// 2. Put a point in every small cube that the surface goes through, and join the points of neighbours.
const pointOf = new Int32Array(field.length).fill(-1)
const position = []
for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
  let [inside, x, y, z, hits] = [0, 0, 0, 0, 0]
  const o = at(i, j, k)
  const corner = [o, o + 1, o + nx, o + nx + 1, o + nx * ny, o + nx * ny + 1, o + nx * ny + nx, o + nx * ny + nx + 1].map((q) => field[q])
  for (const v of corner) if (v < 0) inside++
  if (inside === 0 || inside === 8) continue
  for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) {
    if (corner[a] < 0 === corner[b] < 0) continue
    const t = corner[a] / (corner[a] - corner[b])
    x += (a & 1) + t * ((b & 1) - (a & 1))
    y += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1))
    z += (a >> 2) + t * ((b >> 2) - (a >> 2))
    hits++
  }
  pointOf[o] = position.length / 3
  position.push(LOW[0] + (i + x / hits) * STEP, LOW[1] + (j + y / hits) * STEP, LOW[2] + (k + z / hits) * STEP)
}
let index = []
const steps = [1, nx, nx * ny]
for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
  const o = at(i, j, k)
  for (let axis = 0; axis < 3; axis++) {
    const [inA, inB] = [field[o] < 0, field[o + steps[axis]] < 0]
    if (inA === inB) continue
    const [u, v] = [steps[(axis + 1) % 3], steps[(axis + 2) % 3]]
    const [a, b, c, d] = [pointOf[o - u - v], pointOf[o - v], pointOf[o], pointOf[o - u]]
    if (inA) index.push(a, b, c, a, c, d)
    else index.push(a, c, b, a, d, c)
  }
}
say(`${index.length / 3} triangles`)

// 3. Keep only the biggest piece. Anything that would float in the air is left out, and we hear about it.
{
  const parent = Int32Array.from({ length: position.length / 3 }, (_, i) => i)
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  for (let i = 0; i < index.length; i += 3) {
    parent[find(index[i])] = find(index[i + 1])
    parent[find(index[i + 1])] = find(index[i + 2])
  }
  const pieces = new Map()
  for (let i = 0; i < index.length; i += 3) {
    const root = find(index[i])
    const piece = pieces.get(root) ?? { count: 0, first: index[i] }
    piece.count++
    pieces.set(root, piece)
  }
  const sorted = [...pieces].sort((a, b) => b[1].count - a[1].count)
  for (const [, { count, first }] of sorted.slice(1, 12)) say(`  loose piece left out: ${count} triangles near ${position.slice(first * 3, first * 3 + 3).map((v) => v.toFixed(1))}`)
  index = index.filter((_, i) => find(index[i - (i % 3)]) === sorted[0][0])
}

const read = (x, y, z) => {
  const [fx, fy, fz] = [(x - LOW[0]) / STEP, (y - LOW[1]) / STEP, (z - LOW[2]) / STEP]
  if (fx < 0 || fy < 0 || fz < 0 || fx >= nx - 1 || fy >= ny - 1 || fz >= nz - 1) return 5
  const [i, j, k] = [Math.floor(fx), Math.floor(fy), Math.floor(fz)]
  const [u, v, w] = [fx - i, fy - j, fz - k]
  const o = at(i, j, k)
  const row = (q) => field[q] * (1 - u) + field[q + 1] * u
  const n = nx * ny
  return (row(o) * (1 - v) + row(o + nx) * v) * (1 - w) + (row(o + n) * (1 - v) + row(o + n + nx) * v) * w
}

// 4. Bronze or stone. Raised parts are rubbed light, deep folds are dark with a little green.
const slope = (x, y, z) => {
  const e = STEP * 1.1
  return new THREE.Vector3(read(x + e, y, z) - read(x - e, y, z), read(x, y + e, z) - read(x, y - e, z), read(x, y, z + e) - read(x, y, z - e)).normalize()
}
const DIRECTIONS = Array.from({ length: 40 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 40
  const r = Math.sqrt(1 - y * y)
  return [Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r]
})
const [DARK, BROWN, LIGHT, GREEN] = (person.stone ? [0x6b6152, 0xb8ab95, 0xe2d8c6, 0x80806a] : [0x1c140d, 0x4d3825, 0x876c4b, 0x557562]).map((c) => new THREE.Color(c))
function paint([x, y, z]) {
  const normal = slope(x, y, z)
  // How much of the sky can this place see?
  let [seen, total] = [0, 0]
  for (const [dx, dy, dz] of DIRECTIONS) {
    const facing = dx * normal.x + dy * normal.y + dz * normal.z
    if (facing <= 0.05) continue
    total += facing
    let clear = true
    for (let s = 0.9; s < 22 && clear; s *= 1.32) clear = read(x + normal.x * 0.4 + dx * s, y + normal.y * 0.4 + dy * s, z + normal.z * 0.4 + dz * s) > 0
    if (clear) seen += facing
  }
  const open = seen / total
  const bulge = Math.min(1, Math.max(-1, (read(x + normal.x * 0.9, y + normal.y * 0.9, z + normal.z * 0.9) + read(x - normal.x * 0.9, y - normal.y * 0.9, z - normal.z * 0.9)) * 1.6))
  const cloud = noise(x * 0.13 + 3, y * 0.05 + z * 0.13) * 0.6 + noise(x * 0.5, y * 0.4 + z * 0.5) * 0.4
  const color = BROWN.clone().lerp(DARK, Math.min(1, (1 - open) * 1.15))
  color.lerp(LIGHT, Math.max(0, bulge) * 0.75 * open + Math.max(0, normal.y) * 0.16 * open)
  // Rain leaves green where water stays: in folds, and a little on flat tops.
  const wet = Math.max(0, -bulge) * 0.75 + (1 - open) * 0.42 + Math.max(0, normal.y - 0.6) * 0.3
  color.lerp(GREEN, Math.min(0.6, Math.max(0, wet * (0.85 + cloud) - 0.1)))
  color.multiplyScalar((0.45 + 0.55 * open) * (1 + cloud * 0.12))
  return { normal, color }
}

// 5. Fewer triangles where the surface is flat. First a little, by shape alone, then with the paint and the
// directions of the surface, so that folds, face and colours keep their look.
const { MeshoptSimplifier } = await import('meshoptimizer')
await MeshoptSimplifier.ready
const places = new Float32Array(position)
const fine = MeshoptSimplifier.simplify(new Uint32Array(index), places, 3, Math.min(index.length, 400000 * 3), 0.0004, [])[0]
say(`${fine.length / 3} triangles after the first step`)
const painted = new Map()
const looks = new Float32Array(places.length * 2)
for (const v of new Set(fine)) {
  const { normal, color } = paint([...places.subarray(v * 3, v * 3 + 3)])
  painted.set(v, { normal, color })
  looks.set([...normal, color.r, color.g, color.b], v * 6)
}
say('painted')
const reduce = (from, triangles) => MeshoptSimplifier.simplifyWithAttributes(from, places, 3, looks, 6, [0.015, 0.015, 0.015, 0.05, 0.05, 0.05], null, Math.min(from.length, triangles * 3), 1, [])[0]
const close = reduce(fine, TRIANGLES.close)
const near = reduce(close, TRIANGLES.near)
const far = reduce(near, TRIANGLES.far)
say(`close ${close.length / 3}, near ${near.length / 3}, far ${far.length / 3} triangles`)

// 6. Write the file, with small numbers to keep it light.
const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
function shape(triangles, name) {
  const order = new Map()
  const index = [...triangles].map((v) => {
    if (!order.has(v)) order.set(v, order.size)
    return order.get(v)
  })
  const count = order.size
  const [p, n, c] = [new Int16Array(count * 4), new Int8Array(count * 4), new Uint8Array(count * 4)]
  for (const [v, i] of order) {
    const spot = [...places.subarray(v * 3, v * 3 + 3)]
    const { normal, color } = painted.get(v)
    spot.forEach((value, k) => (p[i * 4 + k] = Math.round(value * 100)))
    normal.toArray().forEach((value, k) => (n[i * 4 + k] = Math.round(value * 127)))
    ;[color.r, color.g, color.b].forEach((value, k) => (c[i * 4 + k] = Math.round(Math.min(1, value) * 255)))
    c[i * 4 + 3] = 255
  }
  const geometry = new THREE.BufferGeometry()
  const lane = (values, normalized) => new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(values, 4), 3, 0, normalized)
  geometry.setAttribute('position', lane(p, false))
  geometry.setAttribute('normal', lane(n, true))
  geometry.setAttribute('color', lane(c, true))
  geometry.setIndex(new THREE.BufferAttribute(count < 65536 ? new Uint16Array(index) : new Uint32Array(index), 1))
  geometry.computeBoundingBox()
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ name: 'bronze', vertexColors: true }))
  mesh.name = name
  mesh.scale.setScalar(METRES / 100)
  mesh.position.y = -BASE * METRES
  say(`${name}: ${count} points`)
  return mesh
}
/** The finest version is a file of its own. Phones never load it. */
async function write(path, meshes) {
  const scene = new THREE.Group()
  scene.name = NAME
  scene.add(...meshes)
  const glb = Buffer.from(await new GLTFExporter().parseAsync(scene, { binary: true }))
  writeFileSync(path, glb)
  say(`${path}: ${Math.round(glb.length / 1024)} KB`)
}
await write(output, [shape(near, 'near'), shape(far, 'far')])
await write(output.replace('.glb', '-close.glb'), [shape(close, 'close')])
process.exit(0)
