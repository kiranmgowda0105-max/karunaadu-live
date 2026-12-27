import * as THREE from 'three'
import { makeAsphalt, makeBlotches, makeFacade, makeTiles, type FacadeStyle } from './textures.ts'

export type MaterialName = 'plain' | 'leaves' | 'painted' | 'wire' | 'glow' | 'road' | 'paving' | 'grass' | 'water' | 'glass' | FacadeStyle

/**
 * Every building is one stretched box, so a normal texture would stretch too.
 * This counts how many windows fit on each wall, then repeats the picture that many times.
 */
const FACADE_UV = `
  #include <uv_vertex>
  {
    float across = abs(normal.x) > 0.5 ? length(instanceMatrix[2].xyz) : length(instanceMatrix[0].xyz);
    float tall = length(instanceMatrix[1].xyz);
    vec2 cells = max(vec2(1.0), floor(vec2(across, tall) / vec2(3.2, 3.1) + 0.5));
    // A different starting window for each building, so neighbours don't look the same.
    float lucky = fract(sin(dot(instanceMatrix[3].xz, vec2(12.99, 78.23)) + normal.x * 3.0 + normal.z * 7.0) * 43758.5);
    vec2 start = floor(vec2(lucky, fract(lucky * 17.0)) * 4.0) / 4.0;
    vec2 wall = abs(normal.y) > 0.5 ? vec2(0.004) : uv * cells / 4.0 + start;
    #ifdef USE_MAP
      vMapUv = wall;
    #endif
    #ifdef USE_EMISSIVEMAP
      vEmissiveMapUv = wall;
    #endif
    #ifdef USE_ROUGHNESSMAP
      vRoughnessMapUv = wall;
    #endif
  }`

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
export function makeMaterials(high: boolean): Record<MaterialName, THREE.Material> {
  const facade = (style: FacadeStyle) => {
    const { map, glow, shine } = makeFacade(style)
    const lamp = { map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0.85 }
    const material = high
      ? new THREE.MeshStandardMaterial({ ...lamp, roughnessMap: shine, roughness: 1, metalness: 0, envMapIntensity: 0.75 })
      : new THREE.MeshLambertMaterial(lamp)
    return patchUv(material, FACADE_UV)
  }
  const laid = (map: THREE.Texture, metres: number, options: THREE.MeshLambertMaterialParameters = {}) =>
    patchUv(new THREE.MeshLambertMaterial({ map, ...options }), worldUv(metres))
  const asphalt = makeAsphalt()
  return {
    plain: laid(makeBlotches(0.07, 0), 7, { flatShading: true }),
    leaves: new THREE.MeshLambertMaterial({ flatShading: true }),
    painted: new THREE.MeshLambertMaterial({ vertexColors: true }),
    wire: new THREE.MeshBasicMaterial(),
    glow: new THREE.MeshBasicMaterial(),
    road: high
      ? patchUv(new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.62, metalness: 0.05, envMapIntensity: 0.5 }), worldUv(12))
      : laid(asphalt, 12),
    paving: laid(makeTiles(), 3),
    grass: laid(makeBlotches(0.28, 5000), 14),
    water: new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0, envMapIntensity: 0.3 }),
    glass: new THREE.MeshStandardMaterial({ roughness: 0.08, metalness: 0.5, envMapIntensity: 1.2 }),
    flats: facade('flats'),
    old: facade('old'),
    office: facade('office'),
    apartment: facade('apartment'),
  }
}

/** Flat things on the ground, and things that shine, don't throw shadows. */
export const CASTS_SHADOW: Record<MaterialName, boolean> = {
  plain: true, leaves: true, painted: true, wire: false, glow: false, road: false, paving: false, grass: false, water: false, glass: true,
  flats: true, old: true, office: true, apartment: true,
}
