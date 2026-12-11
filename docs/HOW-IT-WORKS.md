# How the LBW tracker works

All code is plain JavaScript modules; the numbered steps below map to files.

## 1. Camera from six taps — `js/geometry/camera.js`, `js/store/calibration.js`

World frame: `x` sideways (right as seen from the bowler's end), `y` up,
`z` along the pitch with the batter's stumps at `z = 0`.

* The two stump bases at each end are four known points on the ground plane
  (`y = 0`). Four point pairs give the **ground homography** `H` (DLT).
* A pin-hole camera `P` (3×4) restricted to `y = 0` *is* that homography, so
  three of its columns come straight from `H`. The missing "up" column is
  solved by least squares from the two stump tops (known height).
* From `P` we get the camera centre, a viewing ray for any pixel, the ground
  point under any pixel and the apparent size of a ball anywhere in 3D.
* Calibration is stored normalised (0..1) so it is reused at any processing
  resolution or crop.

## 2. Rolling video buffer — `js/capture/frameBuffer.js`

Every camera frame (via `requestVideoFrameCallback`, with its media timestamp)
is cropped to the bounding box of the pitch corridor and kept for the last few
seconds, sized to a memory budget. A 160-px greyscale thumbnail of the whole
frame is kept as well for shake compensation.

## 3. Hand shake — `js/capture/stabilize.js`

Each frame's thumbnail is matched against the calibration thumbnail (sum of
absolute differences, sub-pixel V-fit). The shift is subtracted from every ball
detection so the track is in calibration coordinates.

## 4. Finding the ball — `js/vision/*`

* **Three-frame differencing**: a pixel belongs to something moving *now* if it
  differs from the frame two before *and* the frame two after (two, not one,
  so a far-away ball moving only a few pixels doesn't collapse to a crescent).
* Connected components → blobs, filtered by the pitch-corridor region of
  interest, expected size (from the camera model), roundness (motion blur
  allowed) and the chosen **ball colour** (HSV).
* **Track linking** (`tracker.js`): dynamic programming over frames. Each
  candidate keeps the best chain ending at it; links must respect a maximum
  jump and a limit on change of velocity; short gaps are allowed.

## 5. Cleaning and segmenting — `js/physics/segment.js`

* `cleanTrack` drops a detection only if it disagrees with **both** the
  extrapolation of the points before it and of those after it, and only when
  isolated — a real kink (bounce, pad) always agrees with one side.
* `findBounce` tests every split with local parabolas on screen height; the
  bounce is the split that explains the data much better than one curve, with
  the ball turning upwards and being the lowest point nearby.

## 6. The flight model — `js/physics/trajectory.js`, `fit3d.js`

Nine parameters: bounce point `(bx, bz)`, bounce time `tb`, velocity into the
bounce `u` and out of it `v`, with gravity (`y` is the ball radius at the
bounce). Full tosses use a six-parameter parabola.

**Levenberg–Marquardt** (`js/math/lm.js`) minimises:

* reprojection error of every tracked point, through a **Huber** loss so that
  biased detections (ball over the white stumps, half hidden by a pad) pull
  linearly, not quadratically;
* a weak apparent-size term (only for balls bigger than 1.5 px);
* soft physics priors: the ball keeps ~88 % of its pace off the pitch,
  rebounds upwards, moves only a little sideways; stays over the pitch and
  above the ground;
* several starting paces (multi-start) because depth along the line of sight
  is the weak direction for a camera behind the bowler.

Outliers are removed one at a time, then 0–4 trailing points are trimmed by
the lowest per-degree-of-freedom error.

## 7. Finding the pad — `scanImpact3d`

A rough fit of the whole track says roughly how far each point is from the
batter. For each frame within ~6 m, fit the path to everything before it and
predict the next two points. If they break away:

1. maybe the ball only wobbled — can the same path absorb them?
2. maybe it just **pitched** — does a bounce in the next few frames explain them?
3. maybe the path was poorly pinned down just after pitching — can a
   *physical* bounce (pace, rebound, seam within limits) absorb them?

Only if none of these hold is it the impact. This handles yorkers that hit the
toe a frame or two after pitching.

## 8. The decision — `js/lbw/*`

`pathToStumps` continues the fitted path from the impact to the stump plane
(with another bounce if it would hit the ground). Then, as in DRS:

| Check | Out | Umpire's call | Not out |
| --- | --- | --- | --- |
| Pitching | in line / outside off / full toss | — | outside leg |
| Impact | in line (centre inside) | less than half the ball in line, shot played | outside leg; outside off with a shot |
| Wickets | centre inside stumps & below bails | ball touches the stumps zone | misses |

Off/leg side depends on batter hand and the camera view (setting).

## 9. Confidence — `js/lbw/confidence.js`

The fit's parameter covariance (`(JᵀJ)⁻¹ σ²`) is sampled (Cholesky) a few
hundred times, the impact time jittered within a frame, and every sample is
re-judged. The agreeing share is then scaled towards 50 % by a track-quality
score (points tracked, fit error, prediction distance, bounce seen or not).

## 10. Testing

* `tests/` — unit tests for every maths module, plus end-to-end tests on
  synthetic tracks and rendered frames.
* `js/sim/*` — a synthetic camera, ball physics with a pad deflection and a
  frame renderer (pitch, stumps, moving bowler, noise). The in-app demo uses
  the same code.
* `tools/benchmark.mjs` — accuracy over scenarios × noise seeds.
