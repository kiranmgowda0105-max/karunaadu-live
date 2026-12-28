// node check.mjs <video> <name>   a frame every 2 seconds, 24 on each sheet
import { ff, OUT } from './paths.mjs'
const [file, name] = process.argv.slice(2)
ff(['-i', file, '-vf', "select='not(mod(n-30\,60))',setpts=N/30/TB,scale=640:360,drawtext=text='%{eif\\:n*2+1\\:d}':x=6:y=6:fontsize=22:fontcolor=yellow:box=1:boxcolor=black,tile=3x9", '-vsync', '0', '-q:v', '3', `${OUT}${name}-%d.jpg`])
