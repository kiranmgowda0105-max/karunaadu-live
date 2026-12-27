import * as THREE from 'three'
import { loadPicture } from './photos.ts'
import { seededRandom } from './textures.ts'

/** Warm grey city haze. Far things fade into it. */
export const FOG_COLOR = 0xc6ccd2
export const SUN_DIRECTION = new THREE.Vector3(-0.8, 0.72, 0.48).normalize()
/** How far across the photo its sun is, from 0 to 1. */
const SUN_IN_PICTURE = 0.602

/** The far background: sky, hills and a hazy skyline. It moves with the player, so it is never reached. */
export function makeBackdrop(onSky: () => void) {
  const group = new THREE.Group()
  const sky = makeSky(onSky)
  group.add(sky, makeHills(), makeSkyline())
  return { group, sky }
}

type SkyMaterial = THREE.ShaderMaterial & { picture: THREE.Texture }

/** A photo of a real sky on a big ball around the city. It is turned so that its sun is where our sunlight comes from. */
function makeSky(onReady: () => void) {
  const picture = loadPicture('sky', '#8fa6c6', false, onReady)
  picture.generateMipmaps = false
  picture.minFilter = THREE.LinearFilter
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { picture: { value: picture }, haze: { value: new THREE.Color().setHex(FOG_COLOR, THREE.LinearSRGBColorSpace) }, gloom: { value: 0 }, asLight: { value: 0 } },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D picture;
      uniform vec3 haze;
      uniform float gloom, asLight;
      varying vec3 direction;
      void main() {
        vec3 d = normalize(direction);
        // The photo holds only the upper half. Its sun is ${SUN_IN_PICTURE} of the way across.
        vec2 at = vec2(fract(atan(d.z, d.x) / 6.28318 + ${(SUN_IN_PICTURE - Math.atan2(SUN_DIRECTION.z, SUN_DIRECTION.x) / (Math.PI * 2)).toFixed(4)}), asin(clamp(d.y, 0.002, 0.998)) / 1.5708);
        vec3 color = texture2D(picture, at).rgb;
        // City air is dusty, so the sky turns pale near the ground.
        color = mix(haze, color, smoothstep(0.0, 0.26, d.y) * 0.94);
        color = mix(color, vec3(dot(color, vec3(0.33))) * vec3(0.8, 0.82, 0.86), gloom);
        // For reflections: real light instead of screen colours, and ground below the horizon.
        vec3 light = pow(color, vec3(2.2)) * 1.5;
        light = mix(light, vec3(0.17, 0.15, 0.13), smoothstep(0.0, -0.06, d.y));
        gl_FragColor = vec4(mix(color, light, asLight), 1.0);
      }`,
  }) as SkyMaterial
  material.picture = picture // Here the clean-up finds it.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(760, 32, 20), material)
  sky.renderOrder = -2
  return sky
}

function makeHills() {
  const random = seededRandom(77)
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }), 30)
  const matrix = new THREE.Matrix4()
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + random() * 0.1
    const wide = 130 + random() * 110
    matrix.makeRotationY(-a).scale(new THREE.Vector3(110, 40 + random() * 55, wide)).setPosition(Math.cos(a) * 560, -6, Math.sin(a) * 560)
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, new THREE.Color(0xaab4bc).lerp(new THREE.Color(0x98a5ae), random()))
  }
  return mesh
}

function makeSkyline() {
  const random = seededRandom(1234)
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }), 150)
  const matrix = new THREE.Matrix4()
  for (let i = 0; i < 150; i++) {
    const a = random() * Math.PI * 2
    const far = 440 + random() * 60
    matrix.makeRotationY(-a).scale(new THREE.Vector3(12, 14 + random() ** 2 * 46, 10 + random() * 20)).setPosition(Math.cos(a) * far, -2, Math.sin(a) * far)
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, new THREE.Color(FOG_COLOR).lerp(new THREE.Color(0x8d99a4), 0.25 + random() * 0.35))
  }
  return mesh
}
