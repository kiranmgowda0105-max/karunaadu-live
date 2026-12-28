import * as THREE from 'three'
import { BRIGHTNESS, bumps, photo, type PhotoName } from './photos.ts'
import { makeFacade, makeLeaves, type FacadeStyle } from './textures.ts'

export type MaterialName = 'plain' | 'leaves' | 'bark' | 'tiles' | 'painted' | 'wire' | 'glow' | 'road' | 'paving' | 'grass' | 'water' | 'glass'
/** Walls and roofs made to the real shape of a building. */
export type SurfaceName = 'plain' | FacadeStyle

/** Bark goes around the trunk, so it has no seams. For the rest: where a point is in the city, and where its photo starts, so photos are laid out in real metres and never stretched. */
const placeCode = (metres: number, around = false) => `
  #include <uv_vertex>
  {
    vec4 spot = vec4(position, 1.0);
    vec3 facing = normal;
    #ifdef USE_INSTANCING
      spot = instanceMatrix * spot;
      facing = mat3(instanceMatrix) * facing;
    #endif
    spot = modelMatrix * spot;
    vSpot = spot.xyz;
    facing = abs(facing);
    vLaid = (facing.y > facing.x + facing.z ? spot.xz : vec2(facing.x > facing.z ? spot.z : spot.x, spot.y)) / ${metres.toFixed(1)};
    ${around ? `vLaid = vec2(uv.x * 2.0, spot.y / ${metres.toFixed(1)});` : ''}
  }`

/** Walls are darker near the ground, where rain splashes mud on them and less light arrives. */
const GRIME = 'diffuseColor.rgb *= mix(vec3(0.62, 0.58, 0.54), vec3(1.0), smoothstep(-0.3, 1.6, vSpot.y));'

type Coat = { photo: THREE.Texture; name: PhotoName; metres: number; grime?: boolean; bumps?: THREE.Texture | null; depth?: number; /** The photo only adds detail to another picture. */ detail?: boolean; lawn?: boolean }

/** Covers a material with a photo of a real surface. */
function cover<T extends THREE.Material>(material: T, { photo: map, name, metres, grime = false, bumps: dents = null, depth = 1, detail = false, lawn = false }: Coat) {
  const bright = BRIGHTNESS[name].toFixed(3)
  // The same photo again, much larger and turned, hides that it repeats.
  // Grass takes only its small light and dark spots from the photo, softened. The greens are ours, in wide calm patches.
  const paint = lawn ? `
    #include <map_fragment>
    {
      float blade = dot(texture2D(photo, vLaid).rgb, vec3(0.333));
      float other = dot(texture2D(photo, vec2(vLaid.x * 0.61 - vLaid.y * 0.79, vLaid.x * 0.79 + vLaid.y * 0.61) * 0.43).rgb, vec3(0.333));
      float wide = dot(texture2D(photo, vLaid.yx * 0.061 + 0.31).rgb, vec3(0.333));
      float light = clamp(0.5 + ((blade + other) * 0.5 / ${bright} - 0.85) * 0.42 + (wide / ${bright} - 0.85) * 0.35, 0.0, 1.0);
      diffuseColor.rgb *= mix(vec3(0.082, 0.128, 0.040), vec3(0.200, 0.250, 0.088), light);
    }` : `
    #include <map_fragment>
    {
      vec3 near = texture2D(photo, vLaid).rgb;
      float wide = texture2D(photo, vLaid.yx * 0.137 + 0.31).g / ${bright};
      diffuseColor.rgb *= ${detail ? `near / ${bright}` : 'near'} * mix(1.0, wide, ${grime ? '0.3' : '0.5'});
      ${grime ? GRIME : ''}
    }`
  const dentCode = `
    #include <normal_fragment_maps>
    {
      vec3 dent = texture2D(dents, vLaid).xyz * 2.0 - 1.0;
      dent.xy *= ${depth.toFixed(2)};
      vec3 along = dFdx(-vViewPosition), up = dFdy(-vViewPosition);
      vec2 du = dFdx(vLaid), dv = dFdy(vLaid);
      vec3 across = cross(up, normal), over = cross(normal, along);
      vec3 t = across * du.x + over * dv.x, b = across * du.y + over * dv.y;
      float size = max(dot(t, t), dot(b, b));
      if (size > 0.0) normal = normalize(mat3(t / sqrt(size), b / sqrt(size), normal) * dent);
    }`
  // Kept on the material itself, so the memory is given back at the end.
  Object.assign(material, { photo: map, dents })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { photo: { value: map } }, dents && { dents: { value: dents } })
    const head = 'varying vec3 vSpot;\nvarying vec2 vLaid;\n'
    shader.vertexShader = head + shader.vertexShader.replace('#include <uv_vertex>', placeCode(metres, name === 'bark'))
    shader.fragmentShader = head + 'uniform sampler2D photo;\n' + (dents ? 'uniform sampler2D dents;\n' : '') + shader.fragmentShader
      .replace('#include <map_fragment>', paint)
      .replace('#include <normal_fragment_maps>', dents ? dentCode : '#include <normal_fragment_maps>')
  }
  // Without this, Three.js would reuse one material's shader for another.
  const key = `${name} ${metres} ${grime} ${dents !== null} ${depth} ${detail} ${lawn}`
  material.customProgramCacheKey = () => key
  return material
}

/** Leaves are lit as if the whole crown were one round thing, from both sides. */
function leafy() {
  const material = new THREE.MeshLambertMaterial({ map: makeLeaves(), alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
  }
  material.customProgramCacheKey = () => 'leafy'
  return material
}

/** High quality has bumps, and reflects the sky in glass and on the road. Low quality uses cheaper paint. */
export function makeMaterials(high: boolean): { materials: Record<MaterialName, THREE.Material>; surfaces: Record<SurfaceName, THREE.Material> } {
  const plaster = photo('plaster')
  const dents = high ? bumps('plaster') : null
  const facade = (style: FacadeStyle) => {
    const { map, glow, shine } = makeFacade(style)
    const lamp = { map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0.35 }
    // Both sides, because the low wall around a flat roof is seen from inside too.
    const paint = { ...lamp, vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.FrontSide }
    const material = high
      ? new THREE.MeshStandardMaterial({ ...paint, roughnessMap: shine, bumpMap: map, bumpScale: 2.2, roughness: 1, metalness: 0, envMapIntensity: 1 })
      : new THREE.MeshLambertMaterial(paint)
    return cover(material, { photo: plaster, name: 'plaster', metres: 4, grime: true, detail: true })
  }
  const laid = (name: Exclude<PhotoName, 'bark'>, metres: number, depth: number, options: THREE.MeshLambertMaterialParameters = {}) =>
    cover(new THREE.MeshLambertMaterial(options), { photo: photo(name), name, metres, bumps: high ? bumps(name) : null, depth })
  const wall = (options: THREE.MeshLambertMaterialParameters) =>
    cover(new THREE.MeshLambertMaterial(options), { photo: plaster, name: 'plaster', metres: 3, grime: true, bumps: dents, depth: 0.8, detail: true })
  const materials = {
    plain: wall({}),
    leaves: leafy(),
    bark: cover(new THREE.MeshLambertMaterial(), { photo: photo('bark'), name: 'bark', metres: 1.4 }),
    tiles: laid('tiles', 3, 1.4),
    painted: new THREE.MeshLambertMaterial({ vertexColors: true }),
    wire: new THREE.MeshBasicMaterial(),
    glow: new THREE.MeshBasicMaterial(),
    road: high
      ? cover(new THREE.MeshStandardMaterial({ roughness: DRY_ROAD, metalness: 0, envMapIntensity: 0.6 }), { photo: photo('road'), name: 'road', metres: 5, bumps: bumps('road'), depth: 0.9 })
      : laid('road', 5, 1),
    paving: laid('paving', 2.6, 1),
    grass: cover(new THREE.MeshLambertMaterial(), { photo: photo('grass'), name: 'grass', metres: 3.2, lawn: true }),
    water: new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0, envMapIntensity: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ roughness: 0.06, metalness: 0.5, envMapIntensity: 1.3 }),
  }
  const surfaces = {
    plain: wall({ vertexColors: true, side: THREE.DoubleSide }),
    flats: facade('flats'), old: facade('old'), office: facade('office'), apartment: facade('apartment'), stone: facade('stone'),
  }
  return { materials, surfaces }
}

export const DRY_ROAD = 0.85

/** Flat things on the ground, and things that shine, don't throw shadows. */
export const CASTS_SHADOW: Record<MaterialName, boolean> = {
  plain: true, leaves: true, bark: true, tiles: true, painted: true, wire: false, glow: false, road: false, paving: false, grass: false, water: false, glass: true,
}
