// Joins the teaser: four quick looks at the real game, the driver, then the new world, with the text and the sound on top.
import { ff, OUT, REPO } from '../paths.mjs'
import { LENGTH } from './plan.mjs'
const old = (name, from, seconds) => ['shots/' + name, from, seconds], clips = [old('vidhana', 1.5, 0.5), old('bike', 1, 0.5), old('cricket', 1, 0.5), old('wedding', 1, 0.5), old('lost', 0.6, 3.5), ['next/go', 0, 4.5], ['next/fly', 0, 3], ['next/mysuru', 0, 8], ['next/hampi', 0, 8], ['next/mangaluru', 0, 8], ['next/all', 0, 5], ['next/behind', 0, 6]], texts = [0, 16, 32]
const args = [], graph = []
clips.forEach(([name, from, seconds], i) => { args.push('-ss', `${from}`, '-t', `${seconds}`, '-i', `${OUT}${name}.mp4`); graph.push(`[${i}:v]fps=30,trim=duration=${seconds},setpts=PTS-STARTPTS${/mysuru|hampi|mangaluru|all/.test(name) ? ',fade=in:d=0.25:color=white' : ''}${name.endsWith('behind') ? ',gblur=sigma=9,eq=brightness=-0.08:saturation=0.9' : ''},setsar=1,format=yuv420p[v${i}]`) })
texts.forEach((t) => args.push('-i', `${OUT}next/text-${t}.mov`)); args.push('-i', `${OUT}next/sound.wav`)
const n = clips.length; graph.push(`${clips.map((_, i) => `[v${i}]`).join('')}concat=n=${n}:v=1:a=0[film]`, `${texts.map((_, i) => `[${n + i}:v]`).join('')}concat=n=${texts.length}:v=1:a=0,format=rgba[text]`, `[film][text]overlay=0:0:eof_action=pass,fade=out:st=${LENGTH - 0.9}:d=0.9,format=yuv420p[v]`)
ff([...args, '-filter_complex', graph.join(';'), '-map', '[v]', '-map', `${n + texts.length}:a`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-maxrate', '14M', '-bufsize', '28M', '-profile:v', 'high', '-r', '30', '-c:a', 'aac', '-b:a', '192k', '-t', `${LENGTH}`, '-movflags', '+faststart', `${REPO}video/next-stop.mp4`])
console.log('video/next-stop.mp4')
