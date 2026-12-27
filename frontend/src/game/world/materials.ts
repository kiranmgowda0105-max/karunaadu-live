import * as THREE from 'three'
import { makeFacade, type FacadeStyle } from './textures.ts'

export type MaterialName = 'plain' | 'glow' | 'road' | 'paving' | 'grass' | 'water' | 'glass' | FacadeStyle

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

export function makeMaterials(): Record<MaterialName, THREE.Material> {
  const facade = (style: FacadeStyle) => {
    const { map, glow } = makeFacade(style)
    const material = new THREE.MeshLambertMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0.85 })
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', FACADE_UV)
    }
    return material
  }
  const flat = () => new THREE.MeshLambertMaterial()
  return {
    plain: new THREE.MeshLambertMaterial({ flatShading: true }),
    glow: new THREE.MeshBasicMaterial(),
    road: flat(),
    paving: flat(),
    grass: flat(),
    water: new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0.4 }),
    glass: new THREE.MeshStandardMaterial({ roughness: 0.1, metalness: 0.5 }),
    flats: facade('flats'),
    old: facade('old'),
    office: facade('office'),
    apartment: facade('apartment'),
  }
}

/** Flat things on the ground, and things that shine, don't throw shadows. */
export const CASTS_SHADOW: Record<MaterialName, boolean> = {
  plain: true, glow: false, road: false, paving: false, grass: false, water: false, glass: true,
  flats: true, old: true, office: true, apartment: true,
}
