# Gully LBW Tracker

A phone-based **LBW (leg before wicket) decision assistant** for gully and local
cricket. The umpire stands behind the bowler's stumps holding the phone. When
the bowler appeals, the umpire taps **APPEAL!** and the app:

1. looks back over the last few seconds of video,
2. finds the ball in every frame and links it into a track,
3. finds where it **pitched** and where it **hit the pad**,
4. fits a real 3D flight path (gravity, one bounce, pace) to the track,
5. projects that path on to the stumps, and
6. applies the ICC DRS rules to give **OUT / NOT OUT with a confidence score**.

It runs entirely on the phone, offline, as a web app (PWA) — nothing to install
from a store and no data leaves the phone.

![screens: verdict, the three checks, replay with the tracked path, stumps view, pitch map](docs/result-screen.png)

## Using it

| Step | What to do |
| --- | --- |
| Pitch size | Calibrate opens with **📏 Pitch size**: the length stump to stump (metres, feet, yards or your own steps; presets for 22/20/18/16 yd) and your stumps' width and height (standard, junior, or measure your bricks/crate). The bowler's-end marks follow the pitch length, or use two marks you measured. |
| Calibrate | Stand behind the bowler's stumps, landscape. Zoom the camera so the far stumps are big but both ends are visible. **Freeze**, then tap the 6 points it asks for. Pinch, **+ / −** or the mouse wheel zooms the frozen picture, two fingers pan, and any dot can be dragged to fine-tune. |
| Settings | Ball type/colour, batter hand, gully rules. The pitch numbers are here too. |
| Umpire | **Start umpiring**, keep the yellow lines on the stumps (the dot turns red if you drift), tap **APPEAL!** after the appeal. |
| Decide | Read the verdict; untick *Batter played a shot* if no shot was offered. If tracking went wrong, **Review track**: tap the ball in each frame, mark bounce/impact, **Re-judge**. |
| Demo | **Try the demo** renders synthetic deliveries and runs them through the real pipeline. |

### Gully rules

* *Umpire's call is OUT* — off by default (benefit of the doubt to the batter).
* *Allow LBW pitching outside leg* — for groups that don't play that rule.
* Any "stumps": set the width/height of your bricks, crate or chalk marks.

## The confidence score

The fit gives not just one path but how uncertain each parameter is. The app
draws hundreds of plausible paths from that uncertainty (plus the uncertainty
in the exact impact frame), re-judges each one, and counts how many agree with
the verdict. That share is then pulled towards 50 % when the tracking itself
was weak: few frames, a rough fit, a long way from pad to stumps. The cloud of
blue dots on the stumps view shows those simulated paths.

## Accuracy (synthetic benchmark)

`node tools/benchmark.mjs 6` renders seven kinds of delivery on a full 22-yard pitch with six noise
seeds each (960×540 @ 60 fps, tennis ball, moving bowler) and runs tracking +
judging end to end:

```
Plumb in front                       truth OUT     ✓98 ✓98 ✓87 ✓99 ✓91 ✓99    err 6.1 cm
Missing leg                          truth NOT OUT ✓100 ✓100 ✓100 ✓100 ✓100 ✓100 err 0.7 cm
Pitched outside leg                  truth NOT OUT ✓100 ✓100 ✓100 ✓100 ✓100 ✓100 err 3.1 cm
Going over the top                   truth NOT OUT ✓96 ✓100 ✓100 ✓100 ✓100 ✓100 err 9.6 cm
Clipping off stump (umpire's call)   truth NOT OUT ✓94 ✓96 ✓100 ✓97 ✓99 ✓98   err 5.0 cm
Hit outside off, playing a shot      truth NOT OUT ✓93 ✓95 ✓100 ✓97 ✓100 ✓98  err 5.3 cm
Yorker on the toe                    truth OUT     ✓89 ✓57 ✓88 ✓84 ✓91 ✓66    err 12.3 cm

Correct 42/42 (100%), mean stump-point error 6.0 cm
```

The same deliveries scaled to other pitches (`PITCH=16 STUMPS=30x60 node tools/benchmark.mjs 4`, 4 seeds each):

| Pitch | Stumps | Correct | Mean error at the stumps |
| --- | --- | --- | --- |
| 22 yd (20.12 m) | standard | 28/28 | 6.5 cm |
| 20 yd (18.29 m) | standard | 28/28 | 4.0 cm |
| 16 m | 30 × 60 cm crate | 27/28 | 5.0 cm |
| 16 yd (14.63 m) | standard | 26/28 | 4.3 cm |
| 12 m | 25 × 55 cm | 25/28 | 13.2 cm |

The misses on short pitches are knife-edge balls (the true path within about
1 cm of the edge of the stumps). Most come out as doubtful (under 85 %), but
not all. Below about 14 m the camera is so close that accuracy drops.


Real grounds are harder (light, shadows, a batter's moving legs, hand shake),
so use the **Review track** screen when the replay doesn't follow the ball.

## Running it

**Open it on your phone:** <https://levixon10.github.io/gully-lbw-tracker/>.
Use *Add to Home Screen* and it works offline after that.

To run your own copy, serve it over **https** (browsers only allow the camera there).

```bash
bash scripts/serve.sh          # HTTPS on your Wi-Fi with a self-signed cert
# or any static https host
npm test                       # 50+ unit and end-to-end tests
node tools/benchmark.mjs 4     # accuracy benchmark
```

Best results: Chrome on Android, 60 fps camera mode, a bright ball.

## How it works

See [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md) for the maths: camera
calibration from six taps, three-frame differencing, dynamic-programming
track linking, change-point bounce detection, the 3D impact scan, the robust
Levenberg–Marquardt fit and the Monte Carlo confidence.

## Limits

One phone is not six synchronised broadcast cameras. Depth along the line of
flight comes mostly from the bounce on the ground and from physics, so very
full deliveries (yorkers) and balls lost behind the batter are the weak spots
— the confidence score drops accordingly. It is a fun aid for friendly games,
not a replacement for a qualified umpire.

Sister project: **gully-edge-detector** (a phone behind the stumps as a
snickometer).
