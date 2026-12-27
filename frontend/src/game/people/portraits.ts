import * as THREE from 'three'
import { Person } from '../person.ts'
import { PLAYER_LOOKS } from './looks.ts'

let pictures: string[] | null = null

/** Small pictures of the four looks, drawn once with the real 3D bodies. */
export function portraits() {
  if (pictures) return pictures
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setSize(150, 260)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  const camera = new THREE.PerspectiveCamera(24, 150 / 260, 0.1, 20)
  camera.position.set(-1.1, 1.25, -4.4)
  camera.lookAt(0, 0.9, 0)
  pictures = PLAYER_LOOKS.map((_, i) => {
    const scene = new THREE.Scene()
    const sun = new THREE.DirectionalLight(0xffe2c0, 3.4)
    sun.position.set(-2, 3, -3)
    const person = new Person(i)
    person.draw(0, 0, 0, 0.12, 0, 0.01)
    scene.add(new THREE.HemisphereLight(0xffffff, 0xc9a58a, 2.4), sun, person.root)
    renderer.render(scene, camera)
    return renderer.domElement.toDataURL('image/png')
  })
  renderer.dispose()
  renderer.forceContextLoss()
  return pictures
}
