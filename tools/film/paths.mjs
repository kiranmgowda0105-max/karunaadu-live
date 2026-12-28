import { mkdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import ffmpeg from 'ffmpeg-static'

/** Everything we make goes into video/, which Git ignores. */
export const REPO = fileURLToPath(new URL('../../', import.meta.url)).replaceAll('\\', '/')
export const OUT = REPO + 'video/film/'
for (const each of ['voices', 'shots', 'text', 'demo', 'sound']) mkdirSync(OUT + each, { recursive: true })

export const FFMPEG = ffmpeg
export function ff(args, options = {}) {
  const done = spawnSync(ffmpeg, ['-hide_banner', '-nostdin', '-y', ...args], { encoding: 'utf8', maxBuffer: 1e9, ...options })
  if (done.status !== 0) throw new Error(String(done.stderr).split('\n').slice(-14).join('\n'))
  return done
}
