# How the film is made

Everything runs on a fixed clock, so the same scripts give the same film again. All videos and sounds go into `video/`, which Git ignores.
Start the game first (`npm run dev` in `frontend/`), then in this folder:

1. `npm install`
2. `node voices.mjs --make` and `node cut.mjs`: the voices (Bulbul). Each is made once; saved ones are never paid for again.
3. `node record.mjs lost oota title vidhana shops metro bike auto cricket wedding tea cow end back`: the city shots (`shots.js`).
4. `node demo.mjs talk <address>`, `lesson`, `book`: the real app in two real browsers. **This uses Sarvam calls**: 3 for each spoken line in a talk.
   The film uses the folders `talk-real`, `lesson` and `book` (`TRY=-real` adds the ending).
   Practise on a server with `SPRING_PROFILES_ACTIVE=fake`, which costs nothing.
5. `node text.mjs`, `node text.mjs how`, `node sound.mjs full`, `node sound.mjs public`
6. `node make.mjs final windows`, `node make.mjs final part lost title explore drive talk learn life how end card`
7. `node make.mjs final join full` and `node make.mjs final join public`

`plan.mjs` holds the order, the times and every text. `stills.mjs` and `check.mjs` make sheets of pictures to look at.
The evening light exists only here (`stage.js`), not in the game.

Your own narration: save it as `video/film/narration-full.wav` (and `narration-public.wav`), then repeat `sound.mjs` and step 7.

## The "Next stop" teaser

`next/` makes `video/next-stop.mp4` (48 seconds): the auto flies to Mysuru, Hampi and Mangaluru. These places are ideas for later and are not in the game.
With the game running on port 5174, from `tools/film`:

1. `node next/rig.mjs film go:4.5 fly:3 mysuru:8 hampi:8 mangaluru:8 all:5 behind:6` renders the floating islands (`next/world.js`).
2. `node next/text.mjs 0 16`, then `16 32`, then `32 48` draws the text.
3. `node next/sound.mjs` makes the music and the sounds in code.
4. `node next/join.mjs` puts it together.
