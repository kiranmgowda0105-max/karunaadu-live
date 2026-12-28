// Turns the files that Blender wrote into small .glb files for the game, and a list of cards that says
// how big each model is and where its signs, shopkeepers, plants and walls go.
// Run: node tools/blender/pack.mjs   (needs: npm install --no-save meshoptimizer, inside frontend)
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const frontend = join(here, '../../frontend')
const { MeshoptEncoder } = await import(pathToFileURL(createRequire(join(frontend, 'package.json')).resolve('meshoptimizer')).href)
await MeshoptEncoder.ready

const raw = join(here, 'out/raw')
const models = readdirSync(raw).filter((name) => name.endsWith('.json')).map((name) => {
  const info = JSON.parse(readFileSync(join(raw, name), 'utf8'))
  return { ...info, bytes: readFileSync(join(raw, name.replace('.json', '.bin'))) }
})

/** Each lane of numbers: how it is stored, and how the game reads it. */
const LANES = {
  position: { type: Int16Array, from: 3, to: 4, gltf: 'POSITION', component: 5122, shape: 'VEC3' },
  normal: { type: Int8Array, from: 3, to: 4, gltf: 'NORMAL', component: 5120, shape: 'VEC3', normalized: true },
  uv: { type: Int16Array, from: 2, to: 2, gltf: 'TEXCOORD_0', component: 5122, shape: 'VEC2' },
  color: { type: Uint8Array, from: 4, to: 4, gltf: '_PAINT', component: 5121, shape: 'VEC4', normalized: true },
  kind: { type: Uint8Array, from: 3, to: 4, gltf: '_KIND', component: 5121, shape: 'VEC4' },
}

/** Reads one version of a model, and joins corners that are equal in every way. */
function read({ bytes, parts }, version) {
  const lanes = parts[version]
  const count = lanes.position[1]
  const wide = {}
  let stride = 0
  for (const [name, { type, from, to }] of Object.entries(LANES)) {
    const values = new type(bytes.buffer.slice(bytes.byteOffset + lanes[name][0], bytes.byteOffset + lanes[name][0] + count * from * type.BYTES_PER_ELEMENT))
    const out = new type(count * to)
    for (let i = 0; i < count; i++) for (let k = 0; k < from; k++) out[i * to + k] = values[i * from + k]
    wide[name] = { bytes: new Uint8Array(out.buffer), stride: to * type.BYTES_PER_ELEMENT, at: stride }
    stride += to * type.BYTES_PER_ELEMENT
  }
  const index = new Uint32Array(bytes.buffer.slice(bytes.byteOffset + lanes.index[0], bytes.byteOffset + lanes.index[0] + lanes.index[1] * 4))
  const seen = new Map()
  const joined = index.map((v) => {
    const key = Object.values(wide).map((lane) => Buffer.from(lane.bytes.buffer, v * lane.stride, lane.stride).toString('latin1')).join('|')
    if (!seen.has(key)) seen.set(key, v)
    return seen.get(key)
  })
  // The order that a graphics card reads fastest and that packs smallest.
  const [remap, unique] = MeshoptEncoder.reorderMesh(joined, true, true)
  for (const lane of Object.values(wide)) {
    const out = new Uint8Array(unique * lane.stride)
    remap.forEach((to, from) => {
      if (to !== 0xffffffff) out.set(lane.bytes.subarray(from * lane.stride, (from + 1) * lane.stride), to * lane.stride)
    })
    lane.bytes = out
  }
  return { lanes: wide, index: joined, count: unique }
}

function writeGlb(path, list) {
  const json = {
    asset: { version: '2.0', generator: 'Karunaadu Live tools/blender' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [],
    buffers: [{ byteLength: 0 }, { byteLength: 0, extensions: { EXT_meshopt_compression: { fallback: true } } }],
    extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
  }
  const chunks = []
  let [size, full] = [0, 0]
  const view = (data, count, stride, mode) => {
    const packed = MeshoptEncoder.encodeGltfBuffer(data, count, stride, mode)
    json.bufferViews.push({
      buffer: 1, byteOffset: full, byteLength: count * stride, ...(mode === 'ATTRIBUTES' && { byteStride: stride }), target: mode === 'ATTRIBUTES' ? 34962 : 34963,
      extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: size, byteLength: packed.length, byteStride: stride, count, mode } },
    })
    const room = Math.ceil(packed.length / 4) * 4
    chunks.push(Buffer.concat([packed, Buffer.alloc(room - packed.length)]))
    size += room
    full += Math.ceil((count * stride) / 4) * 4
    return json.bufferViews.length - 1
  }
  for (const model of list) {
    for (const version of ['near', 'far']) {
      const { lanes, index, count } = read(model, version)
      const attributes = {}
      for (const [name, lane] of Object.entries(lanes)) {
        const { gltf, component, shape, normalized } = LANES[name]
        const accessor = { bufferView: view(lane.bytes, count, lane.stride, 'ATTRIBUTES'), componentType: component, count, type: shape, ...(normalized && { normalized }) }
        if (name === 'position') {
          const p = new Int16Array(lane.bytes.buffer)
          accessor.min = [0, 1, 2].map((k) => Math.min(...Array.from({ length: count }, (_, i) => p[i * 4 + k])))
          accessor.max = [0, 1, 2].map((k) => Math.max(...Array.from({ length: count }, (_, i) => p[i * 4 + k])))
        }
        attributes[gltf] = json.accessors.push(accessor) - 1
      }
      const small = count < 65536
      const order = small ? new Uint16Array(index) : index
      const indices = json.accessors.push({ bufferView: view(new Uint8Array(order.buffer), order.length, small ? 2 : 4, 'TRIANGLES'), componentType: small ? 5123 : 5125, count: order.length, type: 'SCALAR' }) - 1
      json.scenes[0].nodes.push(json.nodes.length)
      // Numbers are kept in steps of 2 millimetres, or 1 centimetre for landmarks.
      json.nodes.push({ name: `${model.name}:${version}`, mesh: json.meshes.length, scale: [1, 1, 1].map(() => 1 / model.card.grain) })
      json.meshes.push({ name: `${model.name}:${version}`, primitives: [{ attributes, indices }] })
    }
  }
  json.buffers[0].byteLength = size
  json.buffers[1].byteLength = full
  const text = Buffer.from(JSON.stringify(json))
  const head = Buffer.concat([text, Buffer.alloc(Math.ceil(text.length / 4) * 4 - text.length, ' ')])
  const body = Buffer.concat(chunks)
  const word = (...values) => Buffer.from(new Uint32Array(values).buffer)
  writeFileSync(path, Buffer.concat([word(0x46546c67, 2, 28 + head.length + body.length), word(head.length, 0x4e4f534a), head, word(body.length, 0x004e4942), body]))
  console.log(path.split(/[\\/]/).pop(), Math.round((28 + head.length + body.length) / 1024), 'KB,', list.length, 'models')
}

const out = join(frontend, 'public/models/city')
mkdirSync(out, { recursive: true })
writeGlb(join(out, 'kit.glb'), models.filter((m) => m.set !== 'landmark'))
for (const model of models.filter((m) => m.set === 'landmark')) writeGlb(join(out, `${model.name}.glb`), [model])
mkdirSync(join(frontend, 'src/game/kit'), { recursive: true })
const cards = Object.fromEntries(models.map((m) => [m.name, m.card]))
writeFileSync(join(frontend, 'src/game/kit/cards.json'), '{\n' + Object.entries(cards).map(([name, card]) => `  ${JSON.stringify(name)}: ${JSON.stringify(card)}`).join(',\n') + '\n}\n')
