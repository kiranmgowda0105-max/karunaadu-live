// Takes the long recordings apart into one file for each line, all equally loud. Saved voices of the game are copied too.
import { readdirSync } from 'node:fs'
import { ff, OUT, REPO } from './paths.mjs'

const CUTS = {
  driver: { ask: [0, 1.5], great: [1.98, 3.5] },
  aman: { oota: [0, 0.6], metro: [0.9, 3.25], much: [3.43, 4.52], less: [4.72, 6.45] },
  kavya: { straight: [0, 1.5], much: [1.86, 2.92], less: [3.27, 4.36] },
}
const even = 'loudnorm=I=-17:TP=-2:LRA=7,aresample=48000'
for (const [who, lines] of Object.entries(CUTS)) for (const [line, [from, to]] of Object.entries(lines)) {
  const long = to - from
  ff(['-ss', `${from}`, '-t', `${long}`, '-i', `${OUT}voices/${who}.wav`, '-af', `afade=t=in:d=0.015,afade=t=out:st=${long - 0.05}:d=0.05,apad=pad_dur=0.25,${even}`, '-ac', '1', `${OUT}voices/${who}-${line}.wav`])
}
const SAVED = REPO + 'backend/src/main/resources/voices/'
const saved = (id) => SAVED + readdirSync(SAVED).find((name) => name.startsWith(id + '-') && /-[0-9a-f]+\.mp3$/.test(name) && name.slice(id.length + 1).match(/^[0-9a-f]+\.mp3$/))
// The aunty: a saved voice, a little deeper, so she does not sound like anyone else.
ff(['-i', saved('slang-oota'), '-af', `aresample=48000,asetrate=48000*0.9,aresample=48000,atempo=1.06,${even}`, '-ac', '1', `${OUT}voices/aunty-oota.wav`])
for (const id of ['cricket-six', 'wedding-eat', 'tea-news', 'tea-really', 'cow-move', 'slang-whatsup', 'talk-2a', 'talk-2b', 'slang-coming']) ff(['-i', saved(id), '-af', even, '-ac', '1', `${OUT}voices/street-${id}.wav`])

// A learner tries slowly first and then once more. Same saved voice, so it costs nothing.
ff(['-i', `${OUT}voices/aman-much.wav`, '-filter_complex', '[0]asplit[a][b];[a]atempo=0.8[slow];[slow][b]concat=n=2:v=0:a=1', `${OUT}voices/aman-much-twice.wav`])
