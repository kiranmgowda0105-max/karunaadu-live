// Makes the whole sound of the film: our own music and street sounds made here in code, and the saved voices.
// node sound.mjs full     node sound.mjs public
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { FFMPEG, OUT } from './paths.mjs'
import { plan } from './plan.mjs'

const which = process.argv[2] ?? 'full', { list, length } = plan(which === 'full')
const R = 48000, N = Math.ceil((length + 0.1) * R)
const bus = () => [new Float32Array(N), new Float32Array(N)]
const music = bus(), street = bus(), voice = bus()
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const add = ([l, r], t, len, f, pan = 0) => { const s = Math.floor(t * R), n = Math.floor(len * R), a = 1 - Math.max(0, pan), b = 1 + Math.min(0, pan); for (let i = 0; i < n && s + i < N; i++) if (s + i >= 0) { const v = f(i / R, i); l[s + i] += v * a; r[s + i] += v * b } }
const partAt = (t) => list.findLast((p) => p.start + 0.3 <= t) ?? list[0]

// Music: plucked strings in the five notes of the Mohanam scale, a soft pad and bass, and a light hand drum in the happy parts.
const hz = (m) => 440 * 2 ** ((m - 69) / 12), beat = 0.7, bar = beat * 4
const pluck = (t, m, vol, pan = 0) => { const p = Math.round(R / hz(m)), string = Float32Array.from({ length: p }, () => rnd() * 2 - 1); let k = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < p; i++) string[i] = (string[i] + string[(i + 1) % p]) / 2; add(music, t, 2.2, (x) => { const v = string[k], n = (k + 1) % p; string[k] = (v + string[n]) * 0.4988; k = n; return v * vol * Math.min(1, (2.2 - x) * 4) }, pan) }
const drum = (t, f, v, pan) => add(music, t, 0.25, (x) => (Math.sin(2 * Math.PI * f * x * (1 + 0.2 * Math.exp(-x * 40))) * Math.exp(-x * 19) + (rnd() - 0.5) * 0.4 * Math.exp(-x * 140)) * v, pan)
const shake = (t, v) => { let before = 0; add(music, t, 0.06, (x) => { const w = rnd() * 2 - 1, o = w - before; before = w; return o * Math.exp(-x * 60) * v }, 0.3) }
const scale = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81]
const tunes = [[5, 0, 4, 0, 6, 5, 0, 4], [3, 0, 4, 5, 0, 4, 2, 0], [2, 0, 3, 4, 0, 3, 2, 0], [4, 0, 5, 7, 0, 6, 5, 0]], roots = [48, 45, 41, 43]
const lastBar = Math.floor((length - 4.2) / bar)
for (let i = 0; i <= lastBar; i++) {
  const t = i * bar, { mood } = partAt(t + 0.4), root = i === lastBar ? 48 : roots[i % 4], held = i === lastBar ? length - t : bar + 0.5
  for (const m of [root, root + 12, root + 16 + (root === 45 ? -1 : 0), root + 19]) add(music, t, held, (x) => (Math.sin(2 * Math.PI * hz(m) * x) + 0.35 * Math.sin(2 * Math.PI * hz(m) * 1.003 * x)) * 0.045 * Math.min(1, x * 1.6, (held - x) * 1.6))
  if (i === lastBar) { for (const [n, m] of [60, 67, 72, 76].entries()) pluck(t + n * 0.09, m, 0.42); break }
  tunes[(i + (i > 7 ? 1 : 0)) % 4].forEach((n, k) => { if (n && !(mood < 0.3 && k % 4)) pluck(t + k * beat / 2, scale[n], 0.36, k % 2 ? 0.3 : -0.3) })
  if (mood > 0.5) for (let q = 0; q < 8; q++) shake(t + q * beat / 2, q % 2 ? 0.07 : 0.035)
  if (mood > 0.75) for (const [q, f, v] of [[0, 95, 0.5], [3, 210, 0.2], [6, 170, 0.24], [8, 95, 0.4], [10, 210, 0.22], [14, 250, 0.18]]) drum(t + q * beat / 4, f, v, q % 4 ? 0.3 : 0)
}

// Street: far traffic (deep noise), a few small horns and birds.
{ let a = 0, b = 0, c = 0, d = 0; const level = (i) => partAt(i / R).street; let now = 0
  for (let i = 0; i < N; i++) { if (i % 256 === 0) now += (level(i) - now) * 0.03; const w = rnd() * 2 - 1, w2 = rnd() * 2 - 1; a += (w - a) * 0.02; b += (a - b) * 0.05; c += (w2 - c) * 0.02; d += (c - d) * 0.05; const slow = 0.8 + 0.2 * Math.sin(i / R * 0.7); street[0][i] += (b * 1.6 + w * 0.0016) * now * slow; street[1][i] += (d * 1.6 + w2 * 0.0016) * now * slow } }
for (const p of list) if (p.street > 0.3) for (let t = p.start + 1.2; t < p.start + p.length - 1; t += 1.6 + rnd() * 2.6) {
  const pan = rnd() * 1.4 - 0.7
  if (rnd() < 0.4) { const f = 390 + rnd() * 120; for (const k of [0, 0.17]) add(street, t + k, 0.12, (x) => (Math.sin(2 * Math.PI * f * x) + 0.4 * Math.sin(2 * Math.PI * f * 2 * x)) * 0.016 * p.street * Math.min(1, x * 80, (0.12 - x) * 60), pan) }
  else for (let k = 0; k < 3; k++) { const f = 2600 + rnd() * 900; add(street, t + k * 0.13, 0.08, (x) => Math.sin(2 * Math.PI * (f * x + 2600 * x * x)) * 0.013 * p.street * Math.sin(Math.PI * x / 0.08), pan) }
}
for (const p of list) if (p.engine) { let low = 0; add(street, p.start, p.length, (x) => { const f = 62 + 9 * Math.min(1, x / 3.8) - (x > 3.8 ? 14 : 0), saw = ((f * x) % 1) * 2 - 1; low += (saw - low) * 0.05; return low * 0.06 * Math.min(1, x, p.length - x) }) }

// Voices.
const load = (file) => { const done = spawnSync(FFMPEG, ['-v', 'error', '-i', file, '-af', 'loudnorm=I=-17:TP=-2:LRA=11', '-f', 'f32le', '-ac', '1', '-ar', `${R}`, '-'], { maxBuffer: 1e9 }); if (done.status) throw new Error(file + done.stderr); return new Float32Array(done.stdout.buffer.slice(done.stdout.byteOffset, done.stdout.byteOffset + done.stdout.length)) }
const put = (to, file, at, vol = 1, pan = 0) => { const s = load(file); add(to, at, s.length / R, (_, i) => (s[i] ?? 0) * vol, pan) }
for (const p of list) {
  for (const one of p.say ?? []) if (one.voice) put(voice, `${OUT}voices/${one.voice}.wav`, p.start + one.at, one.soft ? 0.7 : 1)
  for (const [name, at, pan] of p.murmur ?? []) put(street, `${OUT}voices/${name}.wav`, p.start + at, 0.1, pan)
  let at = p.start
  for (const [name, seconds, from] of p.demo ? p.pieces : []) {
    // The sounds of the recorded app at the moment when they were heard. Aman is a little left, Kavya a little right.
    const folder = `${OUT}demo/${name}/`, { notes } = JSON.parse(readFileSync(folder + 'notes.json')), zero = notes.find((n) => n.what === 'start').at + from * 1000
    for (const n of notes) { const t = (n.at - zero) / 1000; if (t < 0 || t > seconds - 0.4) continue
      if (n.what === 'speaks') put(voice, `${OUT}voices/${n.line}.wav`, at + t, 1, n.who === 'aman' ? -0.35 : 0.35)
      if (n.what === 'heard' && n.size > 5000) put(voice, folder + n.file, at + t, 0.95, n.who === 'aman' ? -0.35 : 0.35) }
    at += seconds - 0.3
  }
}
// Your own voice goes here: video/film/narration-full.wav or narration-public.wav (from the first second of the film).
const mine = `${OUT}narration-${which}.wav`; if (existsSync(mine)) { put(voice, mine, 0); console.log('with narration') }

// The music goes down by itself when somebody speaks.
const mix = bus(); let duck = 1, mood = 0.35, loud = 0
for (let i = 0; i < N; i++) {
  if (i % 480 === 0) { let sum = 0; for (let k = i; k < Math.min(N, i + 4800); k += 8) sum = Math.max(sum, Math.abs(voice[0][k]), Math.abs(voice[1][k])); loud = sum > 0.02 ? Math.min(loud + 1, 1) : Math.max(0, loud - 0.02); const want = loud > 0 ? 0.3 : 1; duck += (want - duck) * (want < duck ? 0.12 : 0.025); mood += (partAt(i / R).mood - mood) * 0.012 }
  const end = Math.min(1, (N - i) / R / 1.8), start = Math.min(1, i / R / 0.5), m = (0.3 + 0.55 * mood) * duck * end * start
  for (const c of [0, 1]) mix[c][i] = Math.tanh(music[c][i] * m * 1.0 + street[c][i] * (0.55 + 0.45 * duck) * end * start + voice[c][i] * 1.15)
}
const b = Buffer.alloc(44 + N * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + N * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(R, 24); b.writeUInt32LE(R * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(N * 4, 40)
for (let i = 0; i < N; i++) { b.writeInt16LE(mix[0][i] * 32000, 44 + i * 4); b.writeInt16LE(mix[1][i] * 32000, 46 + i * 4) }
writeFileSync(`${OUT}sound/${which}.wav`, b)
const rms = (s, from, to) => { let q = 0; for (let i = from * R | 0; i < (to * R | 0); i++) q += s[0][i] ** 2; return (10 * Math.log10(q / ((to - from) * R) + 1e-12)).toFixed(0) }
console.log(which, length.toFixed(1), 's; loudness of each part (dB):', list.map((p) => `${p.id} ${rms(mix, p.start, p.start + p.length - 0.6)}`).join(', '))
