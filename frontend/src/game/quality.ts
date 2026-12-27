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
}

export const QUALITY: Record<Quality, QualitySettings> = {
  high: { view: 280, pixelRatio: 1.75, shadowSize: 2048, shadowReach: 75, traffic: 20, people: 40, dogs: 3, cows: 2 },
  low: { view: 170, pixelRatio: 1, shadowSize: 1024, shadowReach: 38, traffic: 8, people: 15, dogs: 1, cows: 1 },
}

const KEY = 'karunaadu-quality'

/** What the player chose before. Otherwise Low on phones and High on laptops. */
export function startingQuality(): Quality {
  const saved = localStorage.getItem(KEY)
  if (saved === 'high' || saved === 'low') return saved
  return matchMedia('(pointer: coarse)').matches ? 'low' : 'high'
}

export function rememberQuality(quality: Quality) {
  localStorage.setItem(KEY, quality)
}
