import * as THREE from 'three'

// Things that move all the time, such as cloth in the wind or someone on a balcony, are not worked out again for every picture.
// Their movement is kept as a "reel": a texture where every row of numbers is the whole shape at one moment.
// The graphics card reads two moments and mixes them, so a hundred moving flags cost the processor nothing.

export type Reel = { texture: THREE.DataTexture; points: number; pictures: number; /** Pictures a second. */ rate: number }

const WIDTH = 2048
/** One clock for all reels, in seconds. */
export const clock = { value: 0 }
/** A direction as one number: three times 0 to 254. */
const packed = (x: number, y: number, z: number) => Math.round((x + 1) * 127) + Math.round((y + 1) * 127) * 255 + Math.round((z + 1) * 127) * 65025

export class ReelMaker {
  private readonly data: Float32Array
  private readonly size: Omit<Reel, 'texture'>

  constructor(points: number, pictures: number, rate: number) {
    this.size = { points, pictures, rate }
    this.data = new Float32Array(WIDTH * Math.ceil((points * pictures) / WIDTH) * 4)
  }

  set(picture: number, point: number, x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    const at = (picture * this.size.points + point) * 4
    this.data[at] = x
    this.data[at + 1] = y
    this.data[at + 2] = z
    this.data[at + 3] = packed(nx, ny, nz)
  }

  done(): Reel {
    const texture = new THREE.DataTexture(this.data, WIDTH, this.data.length / 4 / WIDTH, THREE.RGBAFormat, THREE.FloatType)
    texture.needsUpdate = true
    return { ...this.size, texture }
  }
}

/** Lets a material take its shape from a reel. Every copy has a number "start", so they do not all move together. */
export function playReel<M extends THREE.Material>(material: M, { texture, points, pictures, rate }: Reel) {
  material.userData.shared = true
  material.customProgramCacheKey = () => 'reel'
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { reel: { value: texture }, reelSize: { value: new THREE.Vector3(points, pictures, rate) }, reelClock: clock })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2D reel;
        uniform vec3 reelSize;
        uniform float reelClock;
        attribute float start;
        vec4 reelAt(int picture) {
          int i = picture * int(reelSize.x) + gl_VertexID;
          return texelFetch(reel, ivec2(i % ${WIDTH}, i / ${WIDTH}), 0);
        }
        vec3 reelWay(float all) {
          float z = floor(all / 65025.0);
          float y = floor((all - z * 65025.0) / 255.0);
          return vec3(all - z * 65025.0 - y * 255.0, y, z) / 127.0 - 1.0;
        }`)
      .replace('#include <beginnormal_vertex>', `
        float reelPlace = mod(reelClock * reelSize.z + start * reelSize.y, reelSize.y);
        int reelNow = int(reelPlace);
        vec4 reelA = reelAt(reelNow);
        vec4 reelB = reelAt((reelNow + 1) % int(reelSize.y));
        vec3 objectNormal = normalize(mix(reelWay(reelA.w), reelWay(reelB.w), fract(reelPlace)));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = mix(reelA.xyz, reelB.xyz, fract(reelPlace));')
  }
  return material
}

/** Many copies of one moving shape. shape brings the index, and colours or picture places if it has them. */
export function manyOf(shape: THREE.BufferGeometry, material: THREE.Material, room: number) {
  const geometry = new THREE.BufferGeometry().setIndex(shape.index)
  for (const [name, lane] of Object.entries(shape.attributes)) geometry.setAttribute(name, lane)
  geometry.setAttribute('start', new THREE.InstancedBufferAttribute(new Float32Array(room), 1).setUsage(THREE.DynamicDrawUsage))
  const mesh = new THREE.InstancedMesh(geometry, material, room)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.count = 0
  mesh.visible = false
  return mesh
}

/** Draws these copies from now on. */
export function place(mesh: THREE.InstancedMesh, list: { matrix: THREE.Matrix4; start?: number }[]) {
  const starts = mesh.geometry.getAttribute('start') as THREE.InstancedBufferAttribute | undefined
  mesh.count = Math.min(list.length, mesh.instanceMatrix.count)
  mesh.visible = mesh.count > 0
  for (let i = 0; i < mesh.count; i++) {
    list[i].matrix.toArray(mesh.instanceMatrix.array, i * 16)
    if (starts) starts.array[i] = list[i].start ?? 0
  }
  mesh.instanceMatrix.needsUpdate = true
  if (starts) starts.needsUpdate = true
}
