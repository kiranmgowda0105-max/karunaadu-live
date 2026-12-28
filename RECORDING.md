# How to record the demo video

## 1. Once
1. `winget install Gyan.FFmpeg`, then open a new terminal.
2. `node tools/make-video.mjs` makes the folder `video/` (it is not in Git).

## 2. The game shots (laptop)
1. Open the game with `?film=1` at the end of the address and wait until the list of keys appears.
2. F11 for the whole screen. Start a screen recorder **with system sound** (Windows: Win + Alt + R, or Snipping Tool, Record).
3. Press a number. Press it again to repeat, or Esc for the list.

| Key | Shot | Length |
| --- | --- | --- |
| 1 | Lost at Majestic | 18 s |
| 2 | City tour | 20 s |
| 3 | Title | as long as you like |
| 4 to 8 | Cricket, wedding, argument, tea stall, cow | as long as you like |

## 3. The voice demo (two real phones)
Not faked by recording mode. Put two people with two phones in the same room code, one with Kannada and one with another language,
and use the screen recorder of a phone, or film both people with a third one. Show the talk and "Learn 3 phrases".
Keep the "translating..." wait short with `cuts.txt`, but don't hide that there is one.

## 4. Put it together
1. Copy the clips to `video/raw`. The number is the order: `1-lost.mp4`, `2-voice.mp4`, `3-city.mp4`, `4-title.mp4`.
2. Record your voice for the whole film as `video/narration.m4a`.
3. Write `video/subtitles.txt`: `0:05 - 0:09 Your words`. For a part of a clip, use `video/cuts.txt`: `2: 0:03 - 0:40`.
4. `node tools/make-video.mjs --check` shows the order and the length. Without `--check` it makes `video/karunaadu-live.mp4`.

## An order that fits 2 minutes
| Time | Clip |
| --- | --- |
| 0:00 | Two people talking on two phones, 8 s. The first thing people see |
| 0:08 | Lost at Majestic, 14 s: the problem |
| 0:22 | Title, 5 s |
| 0:27 | Voice demo on two phones, 50 s: the heart of it |
| 1:17 | City tour, 20 s |
| 1:37 | Cricket or the wedding, 13 s |
| 1:50 | Title again, 10 s |
