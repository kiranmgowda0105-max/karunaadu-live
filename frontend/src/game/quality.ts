export type Quality = 'high' | 'low'

export type QualitySettings = {
  /** How far you can see, in metres. */
  view: number
  pixelRatio: number
  shadowSize: number
  /** Shadows are drawn this far around the player. */
  shadowReach: number
  /** How many vehicles, people and animals live around the player. */
  traffic: number
  people: number
  dogs: number
  cows: number
  /** Draw shadows again every so many pictures. */
  shadowEvery: number
  /** Slower than this many pictures a second for a while, and the game makes itself lighter. */
  target: number
}

export const QUALITY: Record<Quality, QualitySettings> = {
  high: { view: 280, pixelRatio: 1.75, shadowSize: 2048, shadowReach: 75, traffic: 20, people: 40, dogs: 3, cows: 2, shadowEvery: 1, target: 45 },
  low: { view: 170, pixelRatio: 1, shadowSize: 1024, shadowReach: 38, traffic: 8, people: 15, dogs: 1, cows: 1, shadowEvery: 3, target: 45 },
}

const KEY = 'karunaadu-quality'

/** What the player chose before. Otherwise Low on phones and weak laptops, and High on the others. */
export function startingQuality(): Quality {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'high' || saved === 'low') return saved
  } catch {
    // Storage is turned off in some private windows.
  }
  const { hardwareConcurrency = 8, deviceMemory = 8 } = navigator as Navigator & { deviceMemory?: number }
  return matchMedia('(pointer: coarse)').matches || hardwareConcurrency <= 4 || deviceMemory <= 4 ? 'low' : 'high'
}

export function rememberQuality(quality: Quality) {
  try {
    localStorage.setItem(KEY, quality)
  } catch {
    // It will simply not be remembered.
  }
}
