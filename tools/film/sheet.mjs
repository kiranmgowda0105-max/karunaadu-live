// Side by side pictures of a recording: node sheet.mjs talk 1 3 5 ...   (seconds after its start)
import { readFileSync } from 'node:fs'
import { ff, OUT } from './paths.mjs'
const [part, ...times] = process.argv.slice(2), folder = `${OUT}demo/${part}/`
const d = JSON.parse(readFileSync(folder + 'notes.json')), start = d.notes.find((n) => n.what === 'start').at
const at = (list, t) => folder + list.filter((f) => f.at <= start + t * 1000).at(-1).name
const files = times.flatMap((t) => [at(d.aman, +t), at(d.kavya, +t)])
ff([...files.flatMap((f) => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}]`).join('')}xstack=inputs=${files.length}:layout=${files.map((_, i) => `${(i % 2) * 912}_${Math.floor(i / 2) * 780}`).join('|')},scale=1200:-2`, '-frames:v', '1', '-q:v', '3', `${OUT}sheet.jpg`])
