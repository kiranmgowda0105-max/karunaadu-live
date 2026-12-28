# Progress

Last update: December 29, 2026.

## Done

| Phase | What works |
|---|---|
| Smoother phones | On a phone-sized window with the processor slowed 4 times, the busy areas went from about 21-26 to 34-42 pictures a second while loading, and 48-58 when settled. |
| 1. One link everywhere | One address serves the page, the API and the WebSocket. The page waits while a sleeping server wakes up, reconnects by itself, explains a blocked mic, and offers typing. |
| 2. Languages | Eleven languages, all in `backend/src/main/resources/languages.json` and `texts/`. Kannada is always the language you learn. |
| 3. Missions and score | Free Roam and Missions, with a button to switch at any time. Nine missions with four phrases or so each. |

## Opens on any system

- The start screen shows first. The 3D city is downloaded and prepared behind it.
- **Simple view**: the same people, talks, AI practice and missions as a normal page without 3D. It opens by itself when a device
  has no 3D or no graphics card, or when the graphics crash. Anyone can choose it in the menu.
- Weak laptops start on Low quality. The published files also run in browsers from 2021 and 2022.
- Time until the start screen, before and after: normal 14.6 to 0.9 seconds, slow internet 14.3 to 1.7, very slow processor 40 to 3.9,
  no 3D never to 1.4. "Before" was the live site and "after" is a laptop, so part of the difference is the distance to the server.
- **Old saved pages repair themselves** (`OldPages.java`). The first versions let browsers keep the page for years, so it opened only in
  incognito. If the page still can't start, it shows a *Repair and open again* button that keeps your points.
- Still true: the free server sleeps after 15 quiet minutes, and the first visitor then waits about a minute.

## Ready for judges (branch `judge-ready`)

A check of the live site found six problems. Five are fixed in code, and the sixth needs a setting in Render.

- `/health` answers `ok`, for UptimeRobot. It uses no Sarvam call and no file.
- A player who loses the internet keeps the place and the talk for 45 seconds (was 20). Someone who closes the page also stays that long.
- The server itself refuses clips longer than 30 seconds.
- Only our own page may connect (`OnlyOurGame.java`). Other addresses of the game go into `GAME_LINKS`.
- The page can live on its own free static site (`npm run build:site`), so the city opens while the server wakes up. The old link still works.
- **To do in Render:** `SCORE_SECRET` must exist there. Without it, every restart of the server makes old points worthless.
- Still true: a restart of the server ends open talks and lessons.

## Kannada culture (branch `kannada-culture`)

Not live yet. All shapes are made by our own scripts for Blender: `tools/blender/hostels.py` (PG houses) and `culture.py` (truck, drum, flags).

- **Flags.** Yellow-red flags fly on about a third of the roofs, on every PG and on painted flag posts. Strings of small flags hang over some streets.
  Blender worked out once how the cloth moves in the wind. The graphics card only plays that back (`culture/reel.ts`), so many flags cost almost nothing.
- **People in the buildings.** Residents stand on balconies and roofs: they lean on the railing, phone, drink tea or look around (`culture/residents.ts`).
  46 at once on High and 12 on Low, always the closest ones.
- **PGs.** Two kinds of PG house with a Kannada board, an open hall with a desk, a notice board and washing on the balconies. At most eight in an area.
  The owner behind the desk can be talked to at any time, and always gets a place before other shopkeepers do.
- **Mission "Rent a PG".** Five answers: is a room free, sharing, food, advance, gate time. The card also shows what to check before you pay a real advance.
- **Kannada Rajyotsava walk** (`fun/scenes/rally.ts`). The first scene after you arrive: a banner, flag bearers, dollu drummers, dancers and a decorated
  truck with Bhuvaneshwari. It is a festival, with no party and no leader. Traffic drives around it, and it waits for a player who stands in front.
- **Hands really hold things.** The fingers close around poles, drumsticks and umbrellas (`Person.hold`).
- **Walking and umbrellas.** Walk 2.1, jog 3.6 (**C**, or the edge of the thumb pad) and run 6.6 metres a second. The front knee stays loose, so
  nobody marches. On foot the left and right arrows turn the view, and on a phone you can slide on the Run button to look around. In heavy rain people hold an umbrella in one hand.
- Checked in Edge on a laptop: 60 pictures a second on High and on Low at phone size, no objects inside each other in six areas,
  75 page tests and 88 server tests pass. Not checked on a real phone.
- **For Kiran:** 14 new Kannada lines (`pg` and `rally` in `kannada-lines.json`) are marked `checked: no`. They have no saved voices yet, so each one costs
  one text-to-speech call after a server start, when somebody first hears it.

## Solid world (branch `solid-world`)

**Stage 1: one collision system.** `frontend/src/game/collisions.ts` holds all of it.

- Every solid thing is a box, a circle, a wall or the outline of a building, with a **bottom and a top**.
- `world/solids.ts` gives every part its shape at the moment it is drawn, so nothing can be forgotten. Models from Blender do the same:
  `shapes.py` remembers every box and pillar, and `cards.json` carries them to the game.
- People climb up to 0.4 m, slide along walls, and fall from edges. Wheels climb 0.16 m, so a kerb is fine and steps are not.
- AI people and other players ask `floorAt` for the height of the step or platform they are on.
- Below the world, inside something, or shut in on all sides: back to the nearest footpath.
- **F3** shows the shapes. Green can be stepped on, red is a wall, blue is a pole or pillar, yellow is a building.
- Checked: 945 runs into random things in all areas, on foot and in each vehicle. Nobody stayed inside anything.

**Stage 2: a check of every place.** `node tools/check-city.ts [area] [--all]` in `frontend` fills every area the same way as the game
(`world/area.ts`) and lists what is floating, buried, on a road, in a building, overlapping, unsupported or not solid. It takes 4 seconds.
For the parts inside a model, `build.py` now reports everything that does not reach the ground.

What it found, and the causes that were fixed:

- 8 houses and 2 flats stood in the metro line: the choice of a model did not know about the rails.
- Trees reached into walls: only the trunk kept its distance. A tree now gets as big as its place allows.
- Lines on the road went through speed breakers, and the map has a house drawn on another one.
- Lamps, machines on roofs, seats and solar panels hung a little in the air in 9 models.

City Centre and MG Road now use the Blender buildings too.

**Stage 3: Vidhana Soudha.** `tools/blender/vidhana.py` builds it as one connected model of 39,940 triangles: stone base, 18 wide steps with side
walls, three floors, pillars with a foot and a lotus head, the beam and roof on them, corner domes, and the central dome on its drum.
Our own simplified design, without the state emblem. The old building, its loose pillars, its dome and its steps are gone.
People walk up the steps; the risers are 17 cm, so vehicles stay below.

**Stage 4: statues.** Eight statues, each made from a posed person of the game with the clothes as one solid shape: Kempegowda, Ambedkar, Gandhi,
Nehru, Bose, Basaveshwara, Vivekananda and Bhuvaneshwari. The last seven are new and replace the stone blocks with a yellow ball.
- `frontend/tools/statue-people.mjs` holds the pose and clothes of each one. `node tools/build-statue.mjs gandhi Male_Adult_15.fbx` builds one.
- `frontend/src/game/street/statues.ts` puts them on a pedestal with a Kannada and English name plate, in a paved circle. They are downloaded only when you come near.

**Stage 5: the look.** Lawns are now laid out as gardens: paved walks with stone edges, trees at equal distances, low hedges, lamps and benches
(`street/greens.ts`). One walk leads to the steps of Vidhana Soudha.
- Grass: our own two greens in wide calm patches, and it fades out softly over the paving (`world/ground.ts`).
- Palms are one Blender model, so leaves and trunk can't separate. Tree trunks are round with wide roots, and every branch ends inside leaves.
- Most trees are green. Pink and orange ones are about one in ten.
- Flat layers of the ground tell the graphics card which one is on top, so they don't flicker far away.

**Final checks.** Steps walked and run at 4 places. About 976 runs into objects in all six areas on foot and in every vehicle, then 17,770 extra vehicle runs.
They showed two last bugs, both fixed in `driving.ts` and `cityGame.ts`: a vehicle in a gap that is too narrow stays where there was room, and a vehicle
inside something is put back on the road after a second. Two players on the steps see each other at exactly the same place and height.
The height rule now reads the same road outlines as the drawing, so nobody hovers at rounded street corners (`groundHeight` in `world/plan.ts`).
Leaning on a wall and then turning around no longer counts as being stuck.
About 80 fps in every area on this laptop (low quality 91).
Still open: 5 tiny faces lie on each other in the bus station and one metro station; Kannada name plates need a check by a Kannada speaker; no real phone test yet.

## Vehicles from Blender (branch `promo-video`)

All seven vehicles are made by `tools/blender/vehicles.py` with the tools in `forge.py`. Build them with `sh tools/blender/vehicles.sh` (about 15 seconds).

- **One file, three versions.** `vehicles.glb` holds a near, a far and a very simple version of each. The game shows the one that fits the distance (`vehicles/parts.ts`).
- **Moving parts are separate:** wheels, handlebar with fork, pedals, side stand and lamps. `vehicles/makers.ts` puts them together.
- **Driving** (`driving.ts`): the vehicle turns around its back axle, and fast turns are limited by the grip of the tyres.
- **Movement** (`vehicles/index.ts`): bodies nod and roll on springs, two-wheelers lean, and the front wheels point where the vehicle goes.
- **Lights:** brake lamps, white lamps for reversing, and indicators. Yours blink when you turn the steering far at town speed. Traffic blinks before a corner and when it passes something parked.
- **Riders** hold the handlebar, and the cyclist's legs follow the pedals (16 leg positions, made once).
- The server and the voice part did not change. Other players see how you steer, because the game works it out from how fast you turn.

## Buildings from Blender (branch `blender-city`)

The plain buildings of Indiranagar, Koramangala, HSR Layout and Majestic are being replaced by models made in Blender.

1. `tools/blender/surfaces.py` paints the shared surfaces: plaster, brick, stone, concrete, glass, metal, wood, tiles.
2. `tools/blender/parts.py` holds the shared parts. `models.py` builds the 20 buildings from them, `landmarks.py` the landmarks.
3. Build and check: `blender -b --factory-startup -P tools/blender/build.py -- [names] [--no-pictures]`.
   Pictures land in `tools/blender/out/pictures`. The last line must say `PROBLEMS 0`.
4. Pack for the game: `cd frontend && npm install --no-save meshoptimizer`, then `node ../tools/blender/pack.mjs`.
5. In the game, `frontend/src/game/kit/fit.ts` chooses a model for each real outline, `repeats.ts` draws them, `stand.ts` adds words, plants and shopkeepers.
   `landmarks.ts` places the landmarks. Street things go through `kit.model(...)` in `street/`.

All stages are done. Measured on December 28 on Kiran's laptop, in Edge without a window:

| | Indiranagar | Koramangala | HSR Layout | Majestic |
|---|---|---|---|---|
| Laptop, High, 1280 x 720 (pictures a second) | 86 | 83 | 85 | 83 |
| Phone-sized window, processor slowed 4 times | 46 | 44 | 45 | 52 |
| Extra download when you go there | 0.3 MB | 0.1 MB | under 0.1 MB | 0.7 MB |

- Before you can move: 10.9 MB of models and pictures and 0.5 MB of code (was 17.9). Another 7 MB, mostly passers-by, comes a few seconds later.
- Only the area you are in and the next one are built.
- Known: the bus station has 7 tiny overlaps in its yellow edge, and one railway building has 2 hidden ones. Neither is visible.
- Known: about 17 oddly shaped outlines keep the old simple buildings (shops, houses, flats, one cafe), and so do the small roofs beside the railway.
- Known: Koramangala's stadium is not on its real place. That lies outside our map, so it stands on an open plot. Its look and the look
  of the lake gate, the station and the bus station are simple believable versions.

<!-- models -->
| File | Model | Triangles | Far away | State |
|---|---|---|---|---|
| `house-modern` | Modern house | 4000 | 746 | built and checked |
| `shops-3` | Three shops, two floors of homes above | 5908 | 704 | built and checked |
| `flats-5` | Apartments, 5 floors | 5490 | 1218 | built and checked |
| `flats-3` | Apartments, 3 floors | 3914 | 1054 | built and checked |
| `flats-9` | Apartments, 9 floors | 5798 | 2086 | built and checked |
| `house-old` | Old tiled house | 2200 | 532 | built and checked |
| `house-garden` | House with a garden | 3276 | 845 | built and checked |
| `shops-2` | Two shops with homes above | 3430 | 440 | built and checked |
| `shops-4` | Four shops with homes above | 5947 | 1020 | built and checked |
| `office-glass` | Small glass office | 2856 | 556 | built and checked |
| `office-tech` | Large tech office | 4336 | 772 | built and checked |
| `cafe-corner` | Corner cafe | 3402 | 612 | built and checked |
| `cafe-house` | Old house, now a cafe | 3400 | 582 | built and checked |
| `darshini` | Darshini with standing tables | 2869 | 564 | built and checked |
| `bakery` | Bakery and tea stall | 4002 | 489 | built and checked |
| `lodge` | Old lodge | 4696 | 1052 | built and checked |
| `hotel-modern` | Clean modern hotel | 2752 | 831 | built and checked |
| `market` | Busy market building | 3466 | 898 | built and checked |
| `school` | School | 4704 | 1140 | built and checked |
| `clinic` | Clinic and medical shop | 2706 | 430 | built and checked |
| `shop-small` | One shop with a home above | 2580 | 338 | built and checked |
| `house-slim` | Narrow house | 3616 | 560 | built and checked |
| `shop-row` | Shallow shop with a home above | 2438 | 334 | built and checked |
| `house-row` | Shallow house | 2178 | 330 | built and checked |
| `metro-station` | Raised metro station | 4720 | 668 | built and checked |
| `metro-entrance` | Metro entrance with stairs | 2104 | 268 | built and checked |
| `metro-bridge` | Bridge to the platform | 132 | 116 | built and checked |
| `stadium` | Indoor stadium | 2892 | 1208 | built and checked |
| `lake-walk` | Walkway beside the lake, 6 m | 72 | 44 | built and checked |
| `lake-deck` | Viewing deck with a pavilion | 712 | 301 | built and checked |
| `lake-gate` | Gate of the lake park | 568 | 182 | built and checked |
| `bus-station` | Bus station | 14336 | 1292 | 3 faces lie on top of each other, for example at (-18.24, 74.07, 0.06) |
| `station-1` | Station building | 7899 | 1405 | built and checked |
| `station-2` | Railway station | 4621 | 753 | built and checked |
| `station-3` | Station building | 3963 | 749 | built and checked |
| `station-4` | Railway station | 3772 | 428 | 2 faces lie on top of each other, for example at (-11.22, -70.38, 3.0) |
| `station-5` | Station building | 2389 | 813 | built and checked |
| `temple` | Temple | 5218 | 1239 | built and checked |
| `temple-small` | Small temple | 1642 | 710 | built and checked |
| `church` | Church | 2229 | 729 | built and checked |
| `street-lamp` | Street light | 168 | 63 | built and checked |
| `flag-post` | Flagpole with a painted base | 374 | 125 | built and checked |
| `street-bench` | Bench | 364 | 80 | built and checked |
| `tree-guard` | Tree guard | 234 | 42 | built and checked |
| `street-planter` | Planter | 32 | 12 | built and checked |
| `street-bin` | Two bins | 180 | 54 | built and checked |
| `bus-stop` | Bus shelter | 306 | 182 | built and checked |
| `name-board` | Area name board | 208 | 64 | built and checked |
| `road-plate` | Road name plate | 64 | 32 | built and checked |
| `parked-bus` | Bus waiting at the station | 524 | 308 | built and checked |
| `street-palm` | Palm tree | 756 | 152 | built and checked |
| `pg-house` | PG with a hall, a sample room and three floors | 9786 | 1000 | built and checked |
| `pg-slim` | Narrow PG with four floors | 8132 | 986 | built and checked |
| `vidhana-soudha` | Vidhana Soudha | 39940 | 6851 | built and checked |
<!-- /models -->

## How missions work

- `missions.json` holds the nine missions. `kannada-lines.json` holds their Kannada lines.
- The server checks every answer, gives the points and says when a mission is done. The page only shows it.
- Points for a phrase: 30 when spoken right the first time, 20 on a later try, 15 when typed, 10 or 5 when picked from three.
- In *Ask the way* the server chooses the direction, and the page tells it which corner you walked to.
- There is no database. Your best scores are kept in your browser on a card with the server's signature, so nobody can write their own score.

## How a lesson with a local works (branch `learn-from-a-local`)

- In a talk between a Kannada speaker and a learner, either one can start a card of three phrases.
- `Lesson.java` holds the rules, without any network. The stages are SAY, REPEAT, JUDGE and DONE.
- `City.java` keeps the lesson on both players and tells both pages the whole lesson after every change.
- `LessonTalk.java` takes the voice clips while a lesson runs. It compares the words with the phrase and sends the real voice on.
- A phrase counts only when the words match and the local presses *Correct*. The learner gets a stamp and the local 30 Guru points.
- Stamps and points are kept in the browser on a card signed by the server, like mission scores.
- Each clip costs one speech-to-text call. The three meanings are spoken once per language after a server start, then reused.

## Blocked, needs Kiran


- **`SCORE_SECRET` on Render.** It is in `render.yaml`, but Render only creates it after a Blueprint sync, or when typed in by hand.
  Without it, old scores stop counting each time the server restarts.
- **Mission voices.** The new mission lines have no saved voice files. Until they are made once and committed,
  each line costs one text-to-speech call after every server start.
- **The task text stopped at mission 4.** Missions 5 to 8 (bus, medical shop, room, new friend) were our choice.
  Any phase after 3 is not started.

## Not checked yet

- A real phone, an iPhone, Safari and Firefox. All tests ran in Edge on a laptop, at laptop and phone sizes.
- The Kannada lines, by a fluent speaker. The ten translated menus, by people who speak those languages.
- Real Sarvam answers for missions and for the eight new languages. Tests used made-up replies to save credit.
  So how well real speech is matched to the phrases is still unknown.
- Error messages from the server and the jobs of AI people are still in English.

## Not built

- A list of the locals who are online and free. For now you find them in the city by the name above their head.

## Any vehicle, slang, scenes and film (branch `solid-world`)

**Stage 1: any vehicle.** The game starts on foot on a footpath. The Auto / Scooter / Bus buttons are gone.

- **F** (or *Get in*) works for every vehicle: the ones waiting at the kerb in each area, the parked scooters and bikes, and anything in
  traffic within 5.5 m. A moving one stops, its driver steps out on the footpath side, says something funny and walks to the footpath.
- Seven kinds with their own speed, weight and turning in `driving.ts`: auto, scooter, bike, bicycle, car, van, bus.
- Get out with **F**. The vehicle stays, and traffic moves over to pass it when the other half of the road is free (`wayAround` in `route.ts`).
- **The server decides who gets it** (`Vehicles.java`). Every vehicle has an id. The browser sends `take`, and the first one wins; the other
  player reads "Ravi got it first". When a driver disconnects for good, the vehicle is free again where it was left.
- Limit: each browser has its own traffic. Two players see the same parked vehicles and every vehicle that a player has used,
  but not the same car driving past.

**Stage 2: local Kannada.** All 158 lines are in one file, `backend/src/main/resources/kannada-lines.json`: Kannada script, English
letters, meaning, who says it, and `"checked": "no"`. **Kiran still has to read them** and change `no` to `yes`.

- New: the nine lines from Kiran, and 38 friendly ones for drivers, friends and the street scenes. No caste, religion, region or gender jokes.
- 39 lines were spoken once by Bulbul (limit was 40) and saved in `resources/voices`. If a line's words are corrected, only that line
  is spoken again, the next time the real backend runs on the laptop.
- Tap what someone says, or press **T** for the last words, to see the meaning, hear it and save it with ☆. *My Kannada* has a new part, *Street Kannada*.
- Meanings of the new lines are in English and Hindi. The other languages show the English meaning for now.

**Stage 3: lively scenes** (`frontend/src/game/fun/scenes`). At most two near the player, one on weak devices. Each player sees their own.

- **Gully cricket** (8 people): sixes, a lost ball, and "out or not out" arguments. Press **B** near the pitch to bat, then **Space** or *Hit!*.
- **Wedding** (9): drums and our own pipe tune, dancing, and an aunty who calls you to eat. Stays 130 m away from places of worship.
- **Traffic argument** (5): two drivers shout and wave their hands, then the tea seller calms them down. Nobody touches anybody.
- **Tea stall gossip** (4 to 6) and **the cow** (4), which goes only after three horns or 75 seconds.
- Each shows one phrase to learn (*Learn this*). The story of each scene is one function, `acts()`, read from top to bottom.
- Dancing, arguing, bowling and batting are our own arm movements (`people/moves.ts`). All new sounds are made in code (`sound.ts`).
- On weak devices each scene has 4 to 6 people.

**Stage 4: points.** Two numbers at the top left, both counted by the server.

- **Kannada points** (newcomer): 20 for a phrase that is right *without help*. Two ways to earn them:
  - Alone: tap a line, then *Say it without help*. Only the meaning is shown. *Show me* is told to the server first, and then the phrase
    brings no points. Each phrase counts once (`Recall.java`).
  - With a local: a lesson phrase that is right on the first try. After "Again", or when the local had to repeat it, there are no points.
- **Guru points** (local): 10 for each phrase the newcomer learned from them, so 30 for a lesson, as before.
- Points stay in the browser on a signed card. **Without `SCORE_SECRET` on the server they start at 0 after every restart.**
- *Say it without help* uses speech-to-text (about ₹0.04 a try), at most 200 tries a day.

**Stage 5: recording mode** (`frontend/src/game/film`), opened only with `?film=1`. No menus, no names, no buttons.

- **1** LOST: a newcomer with a backpack at the Majestic bus bays. Nine people talk around him, only in Kannada script. 18 seconds.
- **2** CITY: 20 seconds: Vidhana Soudha, Kempegowda, MG Road, Koramangala, the lake road and the bus station.
- **3** TITLE: "Karunaadu Live" over the city. It keeps moving, so stop your recorder when you like.
- **4 to 8** play the street scenes: cricket, wedding, argument, tea stall, cow. **Esc** goes back to the list.
- Every key starts its shot from the first moment, as often as you like. The camera paths are plain numbers in `film/shots.ts`.
- Bug fixed on the way: turning the neck twisted the shoulders (they hang from the neck in this skeleton). Now only the head turns.

**Stage 6: video maker.** `node tools/make-video.mjs` joins the clips in `video/raw` in number order, adds `video/narration.*` and
`video/subtitles.txt`, and writes a 1080p MP4. Phone clips get blurred sides, and the clips become quieter while you speak.
It needs ffmpeg (`winget install Gyan.FFmpeg`). How to record everything: [RECORDING.md](RECORDING.md).

**Final tests (Dec 28, with a fake Sarvam, on one laptop)**

- Works: six vehicle types from the kerb and from traffic, two players and one vehicle, all five scenes, batting, points alone and in a
  lesson, two players talking, all eight film keys, the video maker with test clips. 60 pictures a second. 71 page tests and all server tests pass.
- Not tested: real phones, the real mic with *Say it without help*, and a film made from real recordings.
- Known: traffic and scenes are not the same on every player's screen. The new lines have meanings in English and Hindi only.
  All new Kannada lines still say `"checked": "no"`.
