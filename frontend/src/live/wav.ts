export const WAV_RATE = 16_000

/**
 * Packs sound into a WAV file. Android records WebM and iPhones record MP4, and neither can
 * always play the other's. Every phone can play WAV, and Sarvam accepts it.
 */
export function toWav(samples: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(buffer)
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // Plain sound, not compressed.
  view.setUint16(22, 1, true) // One channel.
  view.setUint32(24, WAV_RATE, true)
  view.setUint32(28, WAV_RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((sample, i) => {
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32_767, true)
  })
  return buffer
}

/** A tenth of a second of nothing. */
export const silence = () => URL.createObjectURL(new Blob([toWav(new Float32Array(1600))], { type: 'audio/wav' }))

/** The phone can always read its own recording, so it unpacks it and packs it again as WAV. */
export async function clipToWav(clip: Blob): Promise<Blob> {
  // This kind of audio context also changes the sound to 16,000 samples a second for us.
  const reader = new OfflineAudioContext(1, 1, WAV_RATE)
  const sound = await reader.decodeAudioData(await clip.arrayBuffer())
  return new Blob([toWav(sound.getChannelData(0))], { type: 'audio/wav' })
}
