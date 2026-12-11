import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBounce, findImpact } from '../js/physics/segment.js';
import { makeDelivery, observe } from '../js/sim/delivery.js';
import { standardCamera } from './helpers.mjs';

const { P } = standardCamera();

test('finds the bounce frame of a good-length ball', () => {
  const d = makeDelivery({ bounce: [0, 6] });
  const pts = observe(d, P, { fps: 60 });
  const { index } = findBounce(pts.filter(p => p.t <= d.tPad));
  assert.notEqual(index, null);
  const tb = (pts[index - 1].t + pts[index].t) / 2;
  assert.ok(Math.abs(tb - d.tBounce) < 2 / 60, `bounce ${tb} vs ${d.tBounce}`);
});

test('finds the pad impact', () => {
  const d = makeDelivery({ bounce: [0, 6], padZ: 1.5 });
  const pts = observe(d, P, { fps: 60 });
  const b = findBounce(pts.filter(p => p.t <= d.tPad)).index;
  const k = findImpact(pts, b);
  const truth = pts.findIndex(p => p.t > d.tPad);
  assert.ok(k < pts.length, 'impact found');
  // 2D search may land a little late; the 3D fit trims the rest.
  const dt = pts[k].t - pts[truth].t;
  assert.ok(dt >= -1 / 60 && dt <= 0.08, `impact index ${k} vs ${truth}`);
});

test('bounce is within one frame across seeds and lengths', () => {
  for (const fps of [30, 60]) for (const bz of [3, 5, 7, 9]) for (let seed = 1; seed <= 5; seed++) {
    const d = makeDelivery({ bounce: [0.1, bz], padZ: 1.3, speed: 22 });
    const pts = observe(d, P, { fps, seed });
    const { index } = findBounce(pts.filter(p => p.t <= d.tPad));
    const truth = pts.findIndex(p => p.t > d.tBounce);
    assert.ok(index !== null && Math.abs(index - truth) <= 1, `fps ${fps} z ${bz} seed ${seed}: ${index} vs ${truth}`);
  }
});

import { cleanTrack } from '../js/physics/segment.js';
test('cleanTrack drops a lone outlier but keeps a real kink', () => {
  const d = makeDelivery({ bounce: [0, 6] });
  const pts = observe(d, P, { fps: 60, noisePx: 0.3 }).filter(p => p.t <= d.tPad);
  const bad = pts.map(p => ({ ...p }));
  bad[10].y += 25;
  const { pts: kept, removed } = cleanTrack(bad);
  assert.equal(removed.length, 1);
  assert.equal(removed[0].t, bad[10].t);
  const b = findBounce(kept).index;
  assert.ok(b !== null, 'bounce survives cleaning');
});
