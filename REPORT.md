# Big city: report (Dec 27, 2026)

Everything is on the local branch `big-city`. Nothing has been pushed.

## What works

Tested in Microsoft Edge on the laptop. All voice tests used **fake translations**.

| Part | Result |
|---|---|
| Two people: join, ask, decline, accept, talk, type, lose the network, come back, leave | 17 of 17 checks passed in the finished city |
| The same talk on the published build, two phone-sized screens | 4 of 4 checks passed |
| Robot drives between all six areas with auto, scooter and bus | 90 of 90 trips arrived |
| Auto passenger and phrase lesson, laptop and phone size | 9 of 9 checks passed on both |
| Traffic, 150 simulated seconds in each of 4 areas | No overlaps, longest wait 14 seconds, 1 of 469 crossings on red |
| Driving at 43 km/h at 14 people | Nobody was touched; the closest was 0.85 m away |
| Unit tests | 42 on the server, 34 on the page |

## Speed

| Setting | Result |
|---|---|
| High, this laptop, 1280 x 760 | 60 fps, the limit of the screen |
| Low, laptop with its processor slowed 4 times | 27 to 31 fps |
| A real phone | **Not tested** |

If a device is slow, the game lowers sharpness, then people and traffic, then how often shadows are drawn.

## What does not work, or was not tested

- **No real phone has been tested**: not the tunnel, the mic, the sound, the speed, or Safari on iPhone.
- **Real Sarvam was not used in the finished city.** 3 of the 5 allowed calls were used earlier, on the older version. The AI phrase voices have only been heard as a test beep.
- **All Kannada and Hindi lines need a fluent speaker's check**: `kannada-lines.json`, and the shop names in `names.ts`.
- **Learning with a real local is only a free talk.** The three-phrase card with "Correct" and "Again", stamps and Guru points are not built. That is step 4 in CLAUDE.md.
- The AI lesson lets you listen. It does not check what you say back.

## Known bugs and limits

- The first time you come near a new area, the picture can stop for about 0.1 seconds. On a slow phone it can be about 0.3 seconds.
- Traffic, AI people, animals, rain and passengers are different on each player's screen. Only players and their vehicles are shared. Signals follow the clock, so they are nearly the same.
- A tree or lamp can stand between the camera and you.
- Clothes can cut through each other a little when people run.
- Building heights, colours and shops are invented. The six areas are joined by shortened roads, so distances between them are not real.
- Each phrase voice costs credit once every time the server restarts, for at most 41 short lines. This is outside the limit of 60 messages a day.

## Connect two phones

Follow "Connect two phones" in [README.md](README.md). Start with `-Fake`, because it is free. Then try once without it.
