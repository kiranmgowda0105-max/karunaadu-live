// Turns the vehicles that Blender wrote into one small file for the game: frontend/public/models/vehicles.glb
// Run: node tools/blender/pack-vehicles.mjs [culture]   With "culture" it does the same for the rally and the flags. (needs: npm install --no-save meshoptimizer, inside frontend)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url)), frontend = join(here, '../../frontend'), set = process.argv[2] ?? 'vehicles', raw = join(here, 'out', set)
const { MeshoptEncoder } = await import(pathToFileURL(createRequire(join(frontend, 'package.json')).resolve('meshoptimizer')).href)
await MeshoptEncoder.ready
const json = {
  asset: { version: '2.0', generator: 'Karunaadu Live tools/blender' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [],
  buffers: [{ byteLength: 0 }, { byteLength: 0, extensions: { EXT_meshopt_compression: { fallback: true } } }],
  extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
}
const chunks = []
let size = 0, full = 0
const view = (data, count, stride, mode) => {
  const packed = MeshoptEncoder.encodeGltfBuffer(data, count, stride, mode), room = Math.ceil(packed.length / 4) * 4
  json.bufferViews.push({ buffer: 1, byteOffset: full, byteLength: count * stride, ...(mode === 'ATTRIBUTES' && { byteStride: stride }), target: mode === 'ATTRIBUTES' ? 34962 : 34963, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: size, byteLength: packed.length, byteStride: stride, count, mode } } })
  chunks.push(Buffer.concat([packed, Buffer.alloc(room - packed.length)]))
  size += room
  full += Math.ceil((count * stride) / 4) * 4
  return json.bufferViews.length - 1
}
const accessor = (more) => json.accessors.push(more) - 1

for (const file of readdirSync(raw).filter((name) => name.endsWith('.json'))) {
  const name = file.replace('.json', ''), { looks, groups } = JSON.parse(readFileSync(join(raw, file), 'utf8')), bytes = readFileSync(join(raw, `${name}.bin`))
  for (const [group, lanes] of Object.entries(groups)) {
    const read = (Type, lane, wide) => new Type(bytes.buffer.slice(bytes.byteOffset + lanes[lane][0], bytes.byteOffset + lanes[lane][0] + lanes[lane][1] * wide * Type.BYTES_PER_ELEMENT))
    const count = lanes.position[1], [p, n, k, index] = [read(Int16Array, 'position', 3), read(Int8Array, 'normal', 3), read(Uint8Array, 'kind', 2), read(Uint32Array, 'index', 1)]
    const [position, normal, paint, finish] = [new Int16Array(count * 4), new Int8Array(count * 4), new Uint8Array(count * 4), new Uint8Array(count * 4)]
    for (let i = 0; i < count; i++) {
      const [color, rough, metal, shines] = looks[k[i * 2]]
      position.set(p.subarray(i * 3, i * 3 + 3), i * 4)
      normal.set(n.subarray(i * 3, i * 3 + 3), i * 4)
      paint.set([...[16, 8, 0].map((s) => ((color ?? 0xffffff) >> s) & 255), shines ? 255 : 0], i * 4)
      // The fourth number of _PAINT says that it shines. _FINISH: how rough, how much metal, how much sky it sees, and whether it takes the paint of its vehicle.
      finish.set([rough * 255, metal * 255, k[i * 2 + 1], color === null ? 255 : 0], i * 4)
    }
    const [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true)
    const sorted = (list) => { const out = new list.constructor(unique * 4); remap.forEach((to, from) => { if (to !== 0xffffffff) out.set(list.subarray(from * 4, from * 4 + 4), to * 4) }); return out }
    const lane = (list, componentType, type, normalized, more) => { const data = sorted(list), stride = 4 * list.BYTES_PER_ELEMENT; return accessor({ bufferView: view(new Uint8Array(data.buffer), unique, stride, 'ATTRIBUTES'), componentType, count: unique, type, ...(normalized && { normalized }), ...more?.(data) }) }
    const range = (data) => ({ min: [0, 1, 2].map((a) => data.reduce((m, v, i) => (i % 4 === a ? Math.min(m, v) : m), 1e9)), max: [0, 1, 2].map((a) => data.reduce((m, v, i) => (i % 4 === a ? Math.max(m, v) : m), -1e9)) })
    const attributes = { POSITION: lane(position, 5122, 'VEC3', false, range), NORMAL: lane(normal, 5120, 'VEC3', true), _PAINT: lane(paint, 5121, 'VEC4', true), _FINISH: lane(finish, 5121, 'VEC4', true) }
    const order = unique < 65536 ? new Uint16Array(index) : index
    const indices = accessor({ bufferView: view(new Uint8Array(order.buffer), order.length, order.BYTES_PER_ELEMENT, 'TRIANGLES'), componentType: unique < 65536 ? 5123 : 5125, count: order.length, type: 'SCALAR' })
    const title = `${name}:${group}`
    json.scenes[0].nodes.push(json.nodes.length)
    json.nodes.push({ name: title, mesh: json.meshes.length, scale: [0.001, 0.001, 0.001] })
    json.meshes.push({ name: title, primitives: [{ attributes, indices }] })
  }
}
json.buffers[0].byteLength = size
json.buffers[1].byteLength = full
const text = Buffer.from(JSON.stringify(json)), head = Buffer.concat([text, Buffer.alloc(Math.ceil(text.length / 4) * 4 - text.length, ' ')]), body = Buffer.concat(chunks)
const word = (...values) => Buffer.from(new Uint32Array(values).buffer), total = 28 + head.length + body.length
writeFileSync(join(frontend, `public/models/${set}.glb`), Buffer.concat([word(0x46546c67, 2, total), word(head.length, 0x4e4f534a), head, word(body.length, 0x004e4942), body]))
console.log(`${set}.glb`, Math.round(total / 1024), 'KB,', json.meshes.length, 'parts')
