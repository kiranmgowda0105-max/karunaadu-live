// Puts the film together.   node make.mjs draft|final windows | part <id>... | join full|public
// "windows" turns the recorded app screens into videos, "part" makes one part, "join" fades the parts together with the sound.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { ff, FFMPEG, OUT, REPO } from './paths.mjs'
import { CUT, FADE, plan } from './plan.mjs'

const [quality, job, ...names] = process.argv.slice(2), draft = quality === 'draft'
const folder = `${OUT}${quality}/`; mkdirSync(folder, { recursive: true })
const code = (crf) => ['-c:v', 'libx264', '-preset', draft ? 'ultrafast' : 'medium', '-crf', `${crf}`, '-pix_fmt', 'yuv420p', '-r', '30']
const { list } = plan()

if (job === 'windows') {
  for (const p of list) for (const [name, seconds, from] of p.demo ? p.pieces : []) await Promise.all(['aman', 'kavya'].map(async (who) => {
    // Every picture stays on the screen exactly as long as it did in the browser.
    const at = `${OUT}demo/${name}/`, d = JSON.parse(readFileSync(at + 'notes.json')), zero = d.notes.find((n) => n.what === 'start').at + from * 1000, frames = d[who]
    const out = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '30', '-i', '-', '-vf', 'scale=912:780', '-c:v', 'libx264', '-preset', 'fast', '-crf', '13', '-pix_fmt', 'yuv420p', `${OUT}demo/${name}-${who}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] })
    for (let i = 0, k = 0; i < Math.round(seconds * 30); i++) { while (k + 1 < frames.length && frames[k + 1].at <= zero + i * 1000 / 30) k++; if (!out.stdin.write(readFileSync(at + frames[k].name))) await new Promise((done) => out.stdin.once('drain', done)) }
    out.stdin.end(); await new Promise((done) => out.on('close', done))
  }))
}

if (job === 'part') for (const id of names) {
  const p = list.find((one) => one.id === id), input = [], graph = []
  const add = (...args) => { input.push(...args); return input.filter((a) => a === '-i').length - 1 }
  // The pictures of this part, one after the other with a short soft change.
  const pieces = p.pieces.map(([name, seconds, from = 0], i) => {
    if (p.demo) { const a = add('-i', `${OUT}demo/${name}-aman.mp4`), k = add('-i', `${OUT}demo/${name}-kavya.mp4`); graph.push(`color=c=0x4a2f45:s=1920x1080:r=30:d=${seconds}[c${i}];[c${i}][${a}:v]overlay=32:136[l${i}];[l${i}][${k}:v]overlay=976:136,trim=duration=${seconds},setpts=PTS-STARTPTS,format=yuv420p[p${i}]`) }
    else { const a = add('-ss', `${from}`, '-t', `${seconds}`, '-i', `${OUT}shots/${name}.mp4`); graph.push(`[${a}:v]setpts=PTS-STARTPTS,fps=30${p.blur ? ',gblur=sigma=14,eq=brightness=-0.1:saturation=0.9' : ''},format=yuv420p,settb=1/30[p${i}]`) }
    if (p.demo) graph[graph.length - 1] = graph.at(-1).replace(/\[p\d+\]$/, `,settb=1/30[p${i}]`)
    return seconds
  })
  let now = 'p0', time = pieces[0]
  for (let i = 1; i < pieces.length; i++) { graph.push(`[${now}][p${i}]xfade=transition=fade:duration=${CUT}:offset=${(time - CUT).toFixed(3)}[j${i}]`); now = `j${i}`; time += pieces[i] - CUT }
  let n = 0
  const text = (name, from, to, soft = 0.4) => {
    const a = add('-loop', '1', '-framerate', '30', '-t', `${p.length}`, '-i', `${OUT}text/${name}.png`); n++
    graph.push(`[${a}:v]format=rgba,fade=in:st=${from}:d=${soft}:alpha=1,fade=out:st=${(to - soft).toFixed(3)}:d=${soft}:alpha=1[t${n}];[${now}][t${n}]overlay=0:0:enable='between(t,${from},${to})':eof_action=pass[o${n}]`); now = `o${n}` }
  if (p.demo) { const a = add('-loop', '1', '-framerate', '30', '-t', `${p.length}`, '-i', `${OUT}text/frame.png`); graph.push(`[${now}][${a}:v]overlay=0:0[f]`); now = 'f' }
  if (p.diagram) { const a = add('-i', `${OUT}text/how.mov`); graph.push(`[${now}][${a}:v]overlay=0:0:eof_action=repeat[d]`); now = 'd' }
  if (p.head) text(`${id}-head`, ...p.headAt)
  if (p.label) text(`${id}-label`, ...p.headAt)
  if (p.card) text(p.card, p.cardAt[0], p.cardAt[1], 0.7)
  for (const [i, one] of (p.say ?? []).entries()) text(`${id}-say${i}`, one.at, +(one.at + one.stay).toFixed(3), 0.2)
  graph.push(`[${now}]trim=duration=${p.length.toFixed(3)},setpts=PTS-STARTPTS${draft ? ',scale=960:540' : ''},format=yuv420p[out]`)
  ff([...input, '-filter_complex', graph.join(';'), '-map', '[out]', ...code(draft ? 26 : 13), `${folder}${id}.mp4`]); console.log(id, 'ok')
}

if (job === 'join') {
  const which = names[0], film = plan(which === 'full'), graph = []
  const sound = `${OUT}sound/${which}.wav`, files = film.list.map((p) => `${folder}${p.id}.mp4`)
  if (!existsSync(sound)) throw new Error('Run sound.mjs first')
  files.forEach((_, i) => graph.push(`[${i}:v]settb=1/30,setpts=PTS-STARTPTS[v${i}]`))
  let now = 'v0'
  film.list.slice(1).forEach((p, i) => { graph.push(`[${now}][v${i + 1}]xfade=transition=fade:duration=${FADE}:offset=${p.start.toFixed(3)}[x${i}]`); now = `x${i}` })
  graph.push(`[${now}]fade=in:st=0:d=0.5,fade=out:st=${(film.length - 0.9).toFixed(3)}:d=0.9[v]`, `[${files.length}:a]loudnorm=I=-15:TP=-2:LRA=11,aresample=48000,alimiter=limit=0.75:level=false[a]`)
  const to = draft ? `${folder}${which}.mp4` : `${REPO}video/${which}.mp4`
  ff([...files.flatMap((f) => ['-i', f]), '-i', sound, '-filter_complex', graph.join(';'), '-map', '[v]', '-map', '[a]', ...code(draft ? 26 : 21), '-maxrate', '10M', '-bufsize', '20M', '-profile:v', 'high', '-c:a', 'aac', '-b:a', '192k', '-t', film.length.toFixed(3), '-movflags', '+faststart', to]); console.log(to, film.length.toFixed(1), 's')
}
