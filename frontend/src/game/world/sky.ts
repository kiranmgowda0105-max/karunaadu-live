import * as THREE from 'three'
import { seededRandom } from './textures.ts'

export const FOG_COLOR = 0xf0b48c
export const SUN_DIRECTION = new THREE.Vector3(-0.8, 0.36, 0.48).normalize()

/** The far background: sunset sky, hills and a hazy skyline. It moves with the player, so it is never reached. */
export function makeBackdrop() {
  const group = new THREE.Group()
  group.add(makeSky(), makeHills(), makeSkyline())
  return group
}

/** A big ball around the city, coloured like a sunset, with a soft sun and thin clouds. */
export function makeSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { sun: { value: SUN_DIRECTION }, gloom: { value: 0 } },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 sun;
      uniform float gloom;
      varying vec3 direction;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec3 d = normalize(direction);
        float up = max(d.y, 0.0);
        vec3 color = mix(vec3(0.95, 0.69, 0.50), vec3(0.92, 0.52, 0.46), smoothstep(0.0, 0.16, up));
        color = mix(color, vec3(0.55, 0.41, 0.60), smoothstep(0.12, 0.42, up));
        color = mix(color, vec3(0.25, 0.27, 0.50), smoothstep(0.38, 0.95, up));
        // Long thin clouds, brighter near the sun.
        vec2 sheet = d.xz / (up + 0.12);
        float cloud = noise(sheet * vec2(0.9, 2.6)) * 0.6 + noise(sheet * vec2(2.3, 6.0)) * 0.4;
        float near = max(dot(d, normalize(sun)), 0.0);
        cloud = smoothstep(0.52, 0.8, cloud) * smoothstep(0.04, 0.2, up) * (1.0 - smoothstep(0.55, 0.9, up));
        color = mix(color, mix(vec3(0.93, 0.58, 0.52), vec3(1.0, 0.82, 0.58), pow(near, 3.0)), cloud * 0.55);
        color += vec3(1.0, 0.55, 0.22) * pow(near, 10.0) * 0.4;
        color = mix(color, vec3(1.0, 0.92, 0.72), smoothstep(0.9965, 0.9975, near));
        // Rain clouds take away the colour.
        color = mix(color, vec3(dot(color, vec3(0.33))) * vec3(0.78, 0.8, 0.88), gloom);
        gl_FragColor = vec4(color, 1.0);
      }`,
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(760, 32, 20), material)
  sky.renderOrder = -2
  return sky
}

function makeHills() {
  const random = seededRandom(77)
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial({ fog: false }), 30)
  const matrix = new THREE.Matrix4()
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + random() * 0.1
    const wide = 130 + random() * 110
    matrix.makeRotationY(-a).scale(new THREE.Vector3(110, 40 + random() * 55, wide)).setPosition(Math.cos(a) * 560, -6, Math.sin(a) * 560)
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, new THREE.Color(0xc98d86).lerp(new THREE.Color(0xa87a8c), random()))
  }
  return mesh
}

function makeSkyline() {
  const random = seededRandom(1234)
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ fog: false }), 150)
  const matrix = new THREE.Matrix4()
  for (let i = 0; i < 150; i++) {
    const a = random() * Math.PI * 2
    const far = 440 + random() * 60
    matrix.makeRotationY(-a).scale(new THREE.Vector3(12, 14 + random() ** 2 * 46, 10 + random() * 20)).setPosition(Math.cos(a) * far, -2, Math.sin(a) * far)
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, new THREE.Color(FOG_COLOR).lerp(new THREE.Color(0xb98086), 0.25 + random() * 0.35))
  }
  return mesh
}
