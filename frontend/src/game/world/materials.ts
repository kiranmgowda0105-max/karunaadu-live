import * as THREE from 'three'
import { makeAsphalt, makeBlotches, makeFacade, makeTiles, type FacadeStyle } from './textures.ts'

export type MaterialName = 'plain' | 'leaves' | 'painted' | 'wire' | 'glow' | 'road' | 'paving' | 'grass' | 'water' | 'glass'
/** Walls and roofs made to the real shape of a building. */
export type SurfaceName = 'plain' | FacadeStyle

/** Pictures for the ground and plain walls are laid out in real metres, so nothing looks stretched. */
const worldUv = (metres: number) => `
  #include <uv_vertex>
  #ifdef USE_MAP
  {
    vec4 spot = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      spot = instanceMatrix * spot;
    #endif
    spot = modelMatrix * spot;
    vMapUv = (abs(normal.y) > 0.5 ? spot.xz : vec2(spot.x + spot.z, spot.y)) / ${metres.toFixed(1)};
    #ifdef USE_BUMPMAP
      vBumpMapUv = vMapUv;
    #endif
  }
  #endif`

function patchUv<T extends THREE.Material>(material: T, code: string) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', code)
  }
  // Without this, Three.js would reuse one material's shader for another.
  material.customProgramCacheKey = () => code
  return material
}

/** High quality reflects the sky in glass and on the road. Low quality uses cheaper paint. */
export function makeMaterials(high: boolean): { materials: Record<MaterialName, THREE.Material>; surfaces: Record<SurfaceName, THREE.Material> } {
  const facade = (style: FacadeStyle) => {
    const { map, glow, shine } = makeFacade(style)
    const lamp = { map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0.85 }
    // Both sides, because the low wall around a flat roof is seen from inside too.
    const paint = { ...lamp, vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.FrontSide }
    return high
      ? new THREE.MeshStandardMaterial({ ...paint, roughnessMap: shine, bumpMap: map, bumpScale: 1.6, roughness: 1, metalness: 0, envMapIntensity: 0.75 })
      : new THREE.MeshLambertMaterial(paint)
  }
  const laid = (map: THREE.Texture, metres: number, options: THREE.MeshLambertMaterialParameters = {}) =>
    patchUv(new THREE.MeshLambertMaterial({ map, ...options }), worldUv(metres))
  // The dark lines and dots of a picture become small dents, so low sunlight shows them.
  const relief = (map: THREE.Texture, bumpScale: number) => (high ? { bumpMap: map, bumpScale } : {})
  const asphalt = makeAsphalt()
  const tiles = makeTiles()
  const materials = {
    plain: laid(makeBlotches(0.07, 0), 7, { flatShading: true }),
    leaves: new THREE.MeshLambertMaterial({ flatShading: true }),
    painted: new THREE.MeshLambertMaterial({ vertexColors: true }),
    wire: new THREE.MeshBasicMaterial(),
    glow: new THREE.MeshBasicMaterial(),
    road: high
      ? patchUv(new THREE.MeshStandardMaterial({ map: asphalt, ...relief(asphalt, 2.2), roughness: 0.62, metalness: 0.05, envMapIntensity: 0.5 }), worldUv(12))
      : laid(asphalt, 12),
    paving: laid(tiles, 3, relief(tiles, 2.6)),
    grass: laid(makeBlotches(0.28, 5000), 14),
    water: new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0, envMapIntensity: 0.3 }),
    glass: new THREE.MeshStandardMaterial({ roughness: 0.08, metalness: 0.5, envMapIntensity: 1.2 }),
  }
  const surfaces = {
    plain: laid(makeBlotches(0.07, 0), 7, { vertexColors: true, side: THREE.DoubleSide }),
    flats: facade('flats'), old: facade('old'), office: facade('office'), apartment: facade('apartment'), stone: facade('stone'),
  }
  return { materials, surfaces }
}

/** Flat things on the ground, and things that shine, don't throw shadows. */
export const CASTS_SHADOW: Record<MaterialName, boolean> = {
  plain: true, leaves: true, painted: true, wire: false, glow: false, road: false, paving: false, grass: false, water: false, glass: true,
}
