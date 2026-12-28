/** city: the 3D world. simple: the same people and talks as a normal page, for devices that can't draw 3D well. */
export type View = 'city' | 'simple'
/** none: can't draw 3D. software: the processor draws every pixel itself, which is far too slow for a game. */
type Graphics = 'none' | 'software' | 'good'

const KEY = 'karunaadu-view'

export const isSoftware = (renderer: string) => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)

function findGraphics(): Graphics {
  try {
    const test = document.createElement('canvas').getContext('webgl2')
    if (!test) return 'none'
    const names = test.getExtension('WEBGL_debug_renderer_info')
    const renderer = String(test.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : test.RENDERER))
    test.getExtension('WEBGL_lose_context')?.loseContext()
    return isSoftware(renderer) ? 'software' : 'good'
  } catch {
    return 'none'
  }
}

/** What the player chose before. Otherwise 3D, if this device has real graphics. */
export function startingView(): { view: View; can3D: boolean } {
  const graphics = findGraphics()
  let saved: string | null = null
  try {
    saved = localStorage.getItem(KEY)
  } catch {
    // Storage is turned off in some private windows.
  }
  const can3D = graphics !== 'none'
  if (!can3D || saved === 'simple') return { view: 'simple', can3D }
  return { view: saved === 'city' || graphics === 'good' ? 'city' : 'simple', can3D }
}

export function rememberView(view: View) {
  try {
    localStorage.setItem(KEY, view)
  } catch {
    // It will simply not be remembered.
  }
}
