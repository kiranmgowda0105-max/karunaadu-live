import * as THREE from 'three'

// All models from Blender share one material, so a whole street is drawn in a few steps.
// A point of a model knows its surface (plaster, brick, glass...), and whether it takes the wall, trim or
// accent colour of its building. The colours belong to each building, so one model has many looks.

const LAYERS = 12
const [GLASS, METAL] = [4, 5]

/** The pictures of all surfaces, one above the other. They arrive later. Until then everything has its plain colour. */
function surfaces(size: number) {
  const texture = new THREE.DataArrayTexture(new Uint8Array(LAYERS * 4).map((_, i) => [128, 128, 128, 215][i % 4]), 1, 1, LAYERS)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 6
  texture.needsUpdate = true
  const pixels = async (file: string) => {
    const image = new Image()
    image.src = `/textures/${file}.webp`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const pen = canvas.getContext('2d', { willReadFrequently: true })!
    // A little at a time, so the game doesn't stop for it.
    const parts: Uint8ClampedArray[] = []
    for (let i = 0; i < LAYERS; i++) {
      const whole = image.width
      pen.setTransform(1, 0, 0, -1, 0, size) // Pictures start at the top, textures at the bottom.
      pen.drawImage(image, 0, i * whole, whole, whole, 0, 0, size, size)
      parts.push(pen.getImageData(0, 0, size, size).data)
      if (i % 3 === 2) await new Promise((done) => setTimeout(done))
    }
    return parts
  }
  void Promise.all([pixels('city-surfaces'), pixels('city-dents')]).then(([look, dents]) => {
    const data = new Uint8Array(size * size * 4 * LAYERS)
    const layer = size * size * 4
    for (let i = 0; i < LAYERS; i++) {
      for (let p = 0; p < layer; p += 4) {
        const at = i * layer + p
        data[at] = look[i][p]
        data[at + 1] = dents[i][p]
        data[at + 2] = dents[i][p + 1]
        data[at + 3] = dents[i][p + 2]
      }
    }
    texture.dispose() // The size changes, so the graphics card needs a new one.
    texture.image = { data, width: size, height: size, depth: LAYERS }
    texture.needsUpdate = true
  }).catch(() => console.warn('The surfaces of the buildings could not be loaded.'))
  return texture
}

const HEAD = 'varying vec3 vPaint;\nvarying vec2 vFlat;\nvarying float vSeen;\nvarying float vGlow;\nflat varying float vLayer;\n'

export function makeSkin(high: boolean) {
  const material = high
    ? new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, envMapIntensity: 1 })
    : new THREE.MeshLambertMaterial()
  const pictures = surfaces(high ? 512 : 256)
  // Kept on the material, so the memory is given back at the end.
  Object.assign(material, { pictures })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.pictures = { value: pictures }
    shader.vertexShader = HEAD + 'attribute vec4 _paint;\nattribute vec4 _kind;\nattribute vec4 wallColor;\nattribute vec4 trimColor;\nattribute vec4 accentColor;\n' + shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      vec3 chosen = _kind.y < 0.5 ? vec3(1.0) : _kind.y < 1.5 ? wallColor.rgb : _kind.y < 2.5 ? trimColor.rgb : accentColor.rgb;
      vPaint = pow(_paint.rgb * chosen, vec3(2.2));
      vSeen = _paint.a;
      vLayer = _kind.x;
      vGlow = _kind.z / 255.0;
      vFlat = uv / 256.0;`)
    shader.fragmentShader = HEAD + 'uniform highp sampler2DArray pictures;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec4 look = texture(pictures, vec3(vFlat, vLayer));
        diffuseColor.rgb = vPaint * look.r * 2.0 * vSeen;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = look.a;')
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vLayer == ${GLASS}.0 ? 0.55 : vLayer == ${METAL}.0 ? 0.3 : 0.0;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vPaint * vGlow * 1.5;')
      .replace('#include <normal_fragment_maps>', high ? `
        {
          vec3 dent = vec3(look.gb * 2.0 - 1.0, 0.0);
          dent.z = sqrt(max(0.05, 1.0 - dot(dent.xy, dent.xy)));
          vec3 along = dFdx(-vViewPosition), up = dFdy(-vViewPosition);
          vec2 du = dFdx(vFlat), dv = dFdy(vFlat);
          vec3 across = cross(up, normal), over = cross(normal, along);
          vec3 t = across * du.x + over * dv.x, b = across * du.y + over * dv.y;
          float size = max(dot(t, t), dot(b, b));
          if (size > 0.0) normal = normalize(mat3(t / sqrt(size), b / sqrt(size), normal) * dent);
        }` : '#include <normal_fragment_maps>')
      // Sky light doesn't reach corners and the ground under balconies.
      .replace('#include <aomap_fragment>', high ? 'reflectedLight.indirectSpecular *= vSeen;' : '')
  }
  material.customProgramCacheKey = () => `skin ${high}`
  return material
}
