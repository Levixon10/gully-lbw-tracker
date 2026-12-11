import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBlobs } from '../js/vision/blobs.js';
import { colourScore, rgbToHsv } from '../js/vision/pixels.js';
import { trackBall } from '../js/vision/trackBall.js';
import { corridorPolygon, makeRoiTest } from '../js/vision/roi.js';
import { renderDelivery } from '../js/sim/render.js';
import { makeDelivery } from '../js/sim/delivery.js';
import { BALL_COLOURS, DEFAULT_SETTINGS } from '../js/config.js';
import { standardCamera, L } from './helpers.mjs';
import { project } from '../js/geometry/camera.js';

test('blob finder measures a square blob', () => {
  const w = 10, h = 10, m = new Uint8Array(w * h);
  for (let y = 2; y < 5; y++) for (let x = 3; x < 6; x++) m[y * w + x] = 1;
  const [b] = findBlobs(m, w, h);
  assert.equal(b.area, 9); assert.equal(b.cx, 4.5); assert.equal(b.cy, 3.5);
});

test('hsv and colour presets', () => {
  assert.deepEqual(rgbToHsv(255, 0, 0).map(v => Math.round(v * 100) / 100), [0, 1, 1]);
  assert.equal(colourScore(BALL_COLOURS.red, 200, 20, 30), 1);
  assert.ok(colourScore(BALL_COLOURS.red, 20, 200, 30) < 0.5);
  assert.equal(colourScore(BALL_COLOURS.any, 1, 2, 3), 1);
});

test('tracks a rendered tennis ball through the delivery', () => {
  const { P } = standardCamera({ width: 960, height: 540 });
  const d = makeDelivery({ bounce: [0.05, 5.5], padZ: 1.4 });
  const frames = renderDelivery(d, P, { width: 960, height: 540, fps: 60, settings: DEFAULT_SETTINGS });
  const inRoi = makeRoiTest(corridorPolygon(P, { zMax: L + 0.8 }));
  const { track } = trackBall(frames, { inRoi, colour: BALL_COLOURS.yellow });
  assert.ok(track.length >= 20, `track length ${track.length}`);
  // The tracked points should be close to the true ball centre.
  let bad = 0;
  for (const p of track) {
    const X = d.model.position(d.params, p.t);
    if (p.t > d.tPad) continue;
    const q = project(P, X);
    if (Math.hypot(q[0] - p.x, q[1] - p.y) > 3) bad++;
  }
  // a few false points (bowler at release) are tolerated: the 3D fit rejects them
  assert.ok(bad <= track.length * 0.2, `${bad} of ${track.length} points off`);
});

import { analyseDelivery } from '../js/pipeline/analyse.js';
test('frames to verdict: plumb delivery is OUT', () => {
  const { P } = standardCamera({ width: 960, height: 540 });
  const d = makeDelivery({ release: [0.2, 2.1, 19], bounce: [0.02, 5], padZ: 1.4 });
  const frames = renderDelivery(d, P, { width: 960, height: 540, fps: 60, settings: DEFAULT_SETTINGS });
  const inRoi = makeRoiTest(corridorPolygon(P, { zMax: L + 0.8 }));
  const { track } = trackBall(frames, { inRoi, colour: BALL_COLOURS.yellow });
  const r = analyseDelivery({ P, track, settings: { ...DEFAULT_SETTINGS, monteCarloSamples: 150 } });
  assert.ok(r.ok, r.error);
  assert.equal(r.verdict, 'OUT', r.decision?.reason);
});
