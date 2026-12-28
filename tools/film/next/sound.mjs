// The sound of the teaser. All of it is made here in code (120 beats a minute, notes of the Mohanam scale), plus four voices we already have.
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { FFMPEG, OUT } from '../paths.mjs'
import { LENGTH } from './plan.mjs'
const R = 48000, N = LENGTH * R, bus = () => [new Float32Array(N), new Float32Array(N)], music = bus(), drums = bus(), fx = bus(), voice = bus()
let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, TAU = Math.PI * 2, hz = (m) => 440 * 2 ** ((m - 69) / 12)
const add = ([l, r], t, len, f, pan = 0) => { const s = Math.round(t * R), n = Math.floor(len * R), a = 1 - Math.max(0, pan), b = 1 + Math.min(0, pan); for (let i = 0; i < n && s + i < N; i++) if (s + i >= 0) { const v = f(i / R); l[s + i] += v * a; r[s + i] += v * b } }
// Instruments
const kick = (t, v = 1) => { let p = 0; add(drums, t, 0.34, (x) => { p += TAU * (46 + 130 * Math.exp(-x * 34)) / R; return Math.sin(p) * Math.exp(-x * 9) * 0.8 * v }) }
const clap = (t, v = 1) => { let b = 0; add(drums, t, 0.22, (x) => { const w = rnd() * 2 - 1; b += (w - b) * 0.35; return (w - b) * (Math.exp(-x * 24) + (x < 0.03 ? Math.abs(Math.sin(x * 330)) * 0.6 : 0)) * 0.42 * v }) }
const hat = (t, v, open) => { let q = 0; add(drums, t, open ? 0.16 : 0.05, (x) => { const w = rnd() * 2 - 1, o = w - q; q = w; return o * Math.exp(-x * (open ? 20 : 80)) * 0.13 * v }, 0.25) }
const dhol = (t, low, v = 1, pan = 0) => { const f = low ? 82 : 235; let p = 0; add(drums, t, 0.3, (x) => { p += TAU * f * (1 + 0.5 * Math.exp(-x * 45)) / R; return (Math.sin(p) + 0.3 * Math.sin(p * 1.6)) * Math.exp(-x * (low ? 11 : 24)) * 0.5 * v + (rnd() - 0.5) * Math.exp(-x * 170) * 0.5 * v }, pan) }
const saw = (p) => (p % 1) * 2 - 1
const chord = (t, len, notes, v, open) => { for (const [k, m] of notes.entries()) for (const [d, pan] of [[0.994, -0.7], [1, 0], [1.006, 0.7]]) { const f = hz(m) * d, o = rnd(); let a = 0, b = 0; add(music, t, len, (x) => { const cut = Math.min(0.9, open(x)); a += (saw(f * x + o) - a) * cut; b += (a - b) * cut; return b * v * Math.min(1, x * 30, (len - x) * 25) }, pan * (k % 2 ? 1 : -1)) } }
const bass = (t, m, len, v = 1) => { const f = hz(m); let a = 0; add(music, t, len, (x) => { a += (saw(f * x) - a) * (0.03 + 0.12 * Math.exp(-x * 14)); return (a * 0.3 + Math.sin(TAU * f * x) * 0.3) * v * Math.min(1, x * 200, (len - x) * 60) }) }
const lead = (t, m, v, pan = 0, soft = 1) => { const f = hz(m); for (const [late, k, side] of [[0, 1, pan], [0.375, 0.35, -0.7], [0.75, 0.16, 0.7]]) add(music, t + late, 0.55, (x) => (Math.sin(TAU * f * x + 2.4 * soft * Math.exp(-x * 9) * Math.sin(TAU * f * 2 * x)) + 0.3 * Math.sin(TAU * f * 2 * x)) * Math.exp(-x * 7) * v * k * Math.min(1, x * 400), side) }
const boom = (t, v = 1) => { let p = 0, l = 0; add(fx, t, 2.4, (x) => { p += TAU * (30 + 60 * Math.exp(-x * 7)) / R; l += ((rnd() * 2 - 1) - l) * (0.04 + 0.4 * Math.exp(-x * 9)); return (Math.sin(p) * Math.exp(-x * 2) * 0.75 + l * Math.exp(-x * 2.6) * 0.5) * v }) }
const rise = (t, len, v = 1) => { let a = 0, p = 0; add(fx, t, len, (x) => { const k = x / len, w = rnd() * 2 - 1; a += (w - a) * (0.02 + 0.6 * k * k); p += TAU * (180 + 1100 * k * k) / R; return ((w - a) * 0.13 * k * k + a * 0.16 * k + Math.sin(p) * 0.05 * k) * v * Math.min(1, (len - x) * 60) }) }
const swoosh = (t, v = 1) => { for (const s of [-1, 1]) { let a = 0, b = 0; add(fx, t - 0.35, 0.9, (x) => { const k = Math.exp(-(((x - 0.35) / 0.15) ** 2)); a += ((rnd() * 2 - 1) - a) * (0.05 + 0.35 * k); b += (a - b) * 0.5; return b * k * 0.7 * v }, s * 0.6) } }
// The tune. Each place has its own colour, the chords stay the same: Do, La, Fa, So.
const roots = [36, 33, 29, 31], chords = [[60, 64, 67, 72], [57, 60, 64, 69], [57, 60, 65, 69], [59, 62, 67, 71]]
const tunes = { M: [72, 0, 76, 79, 0, 76, 74, 72, 74, 0, 76, 74, 72, 0, 69, 0], H: [69, 69, 0, 72, 74, 0, 72, 69, 67, 0, 69, 72, 0, 74, 72, 0], G: [79, 0, 0, 76, 0, 81, 79, 0, 76, 0, 74, 0, 76, 0, 0, 72], A: [84, 0, 81, 79, 84, 0, 81, 79, 76, 79, 81, 0, 79, 76, 74, 72] }
for (const [i, t] of [0, 0.5, 1, 1.5].entries()) { kick(t); clap(t, 0.7); chord(t, 0.3, chords[0], 0.05, () => 0.35); swoosh(t, 0.35); lead(t, [72, 76, 79, 84][i], 0.22) }
for (let t = 2; t < 5.5; t += 0.5) lead(t, [60, 67, 64, 67][(t * 2) % 4], 0.07); rise(3.5, 2, 1.1); boom(5.5, 1); swoosh(5.5)
for (let bar = 0; bar * 2 + 5 < 45; bar++) {
  const t = 5 + bar * 2, k = bar % 4, place = t < 13 ? 'go' : t < 21 ? 'M' : t < 29 ? 'H' : t < 37 ? 'G' : 'A', full = place === 'M' || place === 'A', calm = t >= 11 && t < 13
  for (let q = 0; q < 16; q++) {
    const at = t + q / 8; if (at < 5.5 || at >= 43) continue
    if (!calm && q % 4 === 0) kick(at, place === 'G' ? 0.75 : 1); if (!calm && q % 8 === 4) clap(at, place === 'H' ? 0.5 : 1)
    if (calm && at >= 12) dhol(at, false, 0.25 + (at - 12) * 0.6); if (t >= 9) hat(at, q % 4 === 2 ? 1 : 0.45, q % 4 === 2 && place !== 'H')
    if (place === 'H' || full) { const hit = 'L.hhL.h.L.hhLhLh'[q]; if (hit !== '.') dhol(at, hit === 'L', place === 'H' ? 0.85 : 0.45, hit === 'L' ? -0.2 : 0.3) }
    if (!calm && q % 2 === (place === 'G' ? 0 : q % 4 ? 0 : 1)) bass(at, roots[k] + (q % 8 === 6 ? 12 : 0), 0.13, 0.9)
    const tune = tunes[place]; if (tune && tune[(q + (bar % 2) * 0) % 16]) lead(at, tune[q] + (bar % 2 && q > 11 ? -5 + 5 : 0), place === 'H' ? 0.2 : 0.17, q % 2 ? 0.35 : -0.35, place === 'G' ? 0.4 : 1.2)
    if (place === 'go' && q % 2 === 0) lead(at, chords[k][(q / 2) % 4] + 12, 0.08 + (t - 5) * 0.008)
  }
  if (t < 43) { const from = Math.max(t, 5.5), len = t + 2 - from; chord(from, len, chords[k], (full ? 0.05 : place === 'G' ? 0.036 : 0.032), place === 'go' ? (x) => 0.04 + 0.05 * (t + x - 5) : place === 'H' ? () => 0.12 : (x) => 0.2 + 0.12 * Math.sin((t + x) * 0.8)) }
}
for (const at of [13, 21, 29, 37]) { boom(at, at === 29 ? 0.7 : 1); swoosh(at); rise(at - 2, 2, at === 13 ? 1.3 : 0.8) } boom(42, 0.9); swoosh(42)
chord(43, 5, [48, 60, 64, 67, 72], 0.045, (x) => 0.3 * Math.exp(-x * 0.7) + 0.03); for (const [i, m] of [72, 76, 79, 84, 88].entries()) lead(43 + i * 0.25, m, 0.16, i % 2 ? 0.4 : -0.4)
// Sounds that belong to the pictures: engine, fireworks, landing stones, sea.
{ let a = 0; add(fx, 5.5, 7.5, (x) => { const f = 70 + 55 * Math.min(1, x / 4.5) + (x > 4.5 ? 14 * Math.sin(x * 2) : 0); a += (saw(f * x) - a) * 0.06; return a * 0.055 * Math.min(1, x * 3, 7.5 - x) }) }
for (let i = 0; i < 15; i++) { let b = 0; const pan = rnd() * 1.4 - 0.7; add(fx, 15 + i * 0.4, 1.3, (x) => { const w = rnd() * 2 - 1; b += (w - b) * 0.12; return b * Math.exp(-x * 9) * 0.5 + (x > 0.25 && rnd() < 0.006 ? w * 0.22 * Math.exp(-x * 2) : 0) }, pan) }
for (const o of [0.1, 0.25, 0.4, 0.55, 0.85, 1.1, 1.3, 1.5, 1.75, 1.95, 2.15, 2.5]) { let p = 0; add(fx, 21 + 0.35 + o * 1.25 + 1.15, 0.4, (x) => { p += TAU * (70 + 90 * Math.exp(-x * 40)) / R; return (Math.sin(p) * Math.exp(-x * 13) * 0.4 + (rnd() - 0.5) * Math.exp(-x * 45) * 0.4) }, rnd() - 0.5) }
for (const s of [-1, 1]) { let a = 0, b = 0; add(fx, 28.8, 8.4, (x) => { a += ((rnd() * 2 - 1) - a) * 0.09; b += (a - b) * 0.3; return b * (0.2 + 0.16 * Math.sin(x * 1.5 + s)) * Math.min(1, x * 2, (8.4 - x) * 2) }, s * 0.7) }
// Voices
for (const [file, at, v] of [['driver-ask', 2.5, 1], ['street-wedding-eat', 16.5, 1], ['driver-great', 26, 1], ['street-slang-whatsup', 30.7, 1]]) { const d = spawnSync(FFMPEG, ['-v', 'error', '-i', `${OUT}voices/${file}.wav`, '-af', 'loudnorm=I=-16:TP=-2:LRA=11', '-f', 'f32le', '-ac', '1', '-ar', `${R}`, '-'], { maxBuffer: 1e9 }); if (d.status) throw new Error(file + d.stderr); const s = new Float32Array(d.stdout.buffer.slice(d.stdout.byteOffset, d.stdout.byteOffset + (d.stdout.length & ~3))); let i = 0; add(voice, at, s.length / R, () => (s[i++] ?? 0) * v * 1.1) }
// Mix: the music breathes with the kick, and goes down when somebody speaks.
const all = new Float32Array(N * 2); let duck = 1, quiet = 0; for (let i = 0; i < N; i++) { const t = i / R; if (i % 240 === 0) { let s = 0; for (let k = i; k < Math.min(N, i + 6000); k += 12) s = Math.max(s, Math.abs(voice[0][k])); quiet = s > 0.02 ? 60 : Math.max(0, quiet - 1); duck += ((quiet ? 0.32 : 1) - duck) * (quiet ? 0.12 : 0.03) } const pump = t > 5.5 && t < 43 && !(t > 11 && t < 13) ? 0.45 + 0.55 * Math.min(1, ((t * 2) % 1) * 2.2) : 1, end = Math.min(1, (LENGTH - t) / 1.6); for (const c of [0, 1]) all[i * 2 + c] = Math.tanh((music[c][i] * pump * 1.05 + drums[c][i] * 0.72 + fx[c][i] * 0.8) * duck * end * 0.95 + voice[c][i] * end) * 0.92 }
const raw = `${OUT}next/sound.f32`; writeFileSync(raw, Buffer.from(all.buffer)); const done = spawnSync(FFMPEG, ['-y', '-v', 'error', '-f', 'f32le', '-ar', `${R}`, '-ac', '2', '-i', raw, '-af', 'highpass=f=28,loudnorm=I=-14:TP=-1.5:LRA=11,alimiter=limit=0.8:level=false', '-ar', `${R}`, `${OUT}next/sound.wav`]); if (done.status) throw new Error(String(done.stderr))
const db = (from, to) => { let q = 0; for (let i = from * R * 2; i < to * R * 2; i++) q += all[i] ** 2; return (10 * Math.log10(q / ((to - from) * R * 2) + 1e-12)).toFixed(0) }
console.log('loudness', [[0, 2], [2, 5], [6, 10], [11, 13], [13, 21], [21, 29], [29, 37], [37, 42], [43, 47]].map(([a, b]) => `${a}-${b}s ${db(a, b)}`).join(', '), 'loudest', Math.max(...Array.from({ length: LENGTH }, (_, s) => all.subarray(s * R * 2, (s + 1) * R * 2).reduce((m, v) => Math.max(m, Math.abs(v)), 0))).toFixed(2))
