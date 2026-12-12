import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyseDelivery } from '../js/pipeline/analyse.js';
import { makeDelivery, observe } from '../js/sim/delivery.js';
import { DEFAULT_SETTINGS } from '../js/config.js';
import { standardCamera } from './helpers.mjs';
import { lookAtCamera } from '../js/sim/synthCamera.js';

const { P } = standardCamera();
const settings = { ...DEFAULT_SETTINGS, monteCarloSamples: 200 };

function run(opts, { fps = 60, seed = 4, shotOffered = true } = {}) {
  const d = makeDelivery(opts);
  const track = observe(d, P, { fps, seed }).map(({ t, x, y, r }) => ({ t, x, y, r }));
  return analyseDelivery({ P, track, settings, shotOffered });
}

test('plumb in front is OUT with high confidence', () => {
  const r = run({ release: [0.2, 2.1, 19], bounce: [0.02, 5], padZ: 1.4 });
  assert.ok(r.ok, r.error);
  assert.equal(r.verdict, 'OUT', r.decision.reason);
  assert.ok(r.confidence > 0.75, `confidence ${r.confidence}`);
});

test('ball pitching outside leg is NOT OUT', () => {
  // right-hander: leg side is +x
  const r = run({ release: [0.6, 2.1, 19], bounce: [0.45, 5], sideways: -1.8, padZ: 1.4 });
  assert.ok(r.ok, r.error);
  assert.equal(r.decision.pitching, 'outside-leg');
  assert.equal(r.verdict, 'NOT OUT');
});

test('ball going well over the stumps is NOT OUT', () => {
  const r = run({ release: [0.2, 2.1, 19], bounce: [0, 8.5], bounceRestitution: 0.9, padZ: 2.5 });
  assert.ok(r.ok, r.error);
  assert.equal(r.decision.wickets, 'missing', JSON.stringify(r.geometry.atStumps));
  assert.equal(r.verdict, 'NOT OUT');
});

test('too short a track is rejected politely', () => {
  const r = analyseDelivery({ P, track: [{ t: 0, x: 1, y: 1 }], settings });
  assert.equal(r.ok, false);
});

test('a track that stops far from the batter is refused', () => {
  const d = makeDelivery({ bounce: [0, 6], padZ: 1.3 });
  const track = observe(d, P, { fps: 60, seed: 2 }).filter(p => p.true[2] > 8).map(({ t, x, y, r }) => ({ t, x, y, r }));
  const r = analyseDelivery({ P, track, settings });
  assert.equal(r.ok, false);
  assert.match(r.error, /lost|few/i);
});

test('yorker hitting the toe two frames after pitching is OUT', () => {
  const r = run({ release: [0.2, 2.2, 19], bounce: [0.0, 1.6], speed: 26, padZ: 0.9 }, { seed: 3 });
  assert.ok(r.ok, r.error);
  assert.equal(r.verdict, 'OUT', r.decision.reason);
});

test('impact outside off depends on the shot', () => {
  const opts = { release: [0.1, 2.1, 19], bounce: [-0.05, 4.6], sideways: -0.45, padZ: 1.2 };
  const a = run(opts, { shotOffered: true });
  assert.ok(a.ok, a.error);
  assert.equal(a.decision.impact, 'outside-off');
  assert.equal(a.verdict, 'NOT OUT');
});

import { implausible } from '../js/pipeline/analyse.js';
test('a static wobble is not a delivery', () => {
  // points jittering around one pixel: the timer digits on a test pattern
  const track = Array.from({ length: 30 }, (_, i) => ({ t: i / 30, x: 120 + (i % 3), y: 200 + ((i * 7) % 4), r: 2 }));
  const r = analyseDelivery({ P, track, settings });
  assert.equal(r.ok, false);
});

test('a real delivery passes the plausibility gate', () => {
  const r = run({ bounce: [0, 5] });
  assert.ok(r.ok, r.error);
  assert.equal(implausible(r.fit, r.track[0].t, r.tImpact, settings), null);
});

// A short gully pitch (16 yd) with a crate as the stumps: the same code must
// judge it, using only the measurements from the pitch-size screen.
const short = { ...DEFAULT_SETTINGS, monteCarloSamples: 200, pitchLength: 14.63, stumpWidth: 0.36, stumpHeight: 0.5 };
const Pshort = lookAtCamera({ eye: [0.1, 1.7, short.pitchLength + 1.2], target: [0, 0.3, 0], width: 1280, height: 720, fovDeg: 40 });
const runShort = (opts, seed = 5) => {
  const d = makeDelivery(opts);
  const track = observe(d, Pshort, { fps: 60, seed }).map(({ t, x, y, r }) => ({ t, x, y, r }));
  return analyseDelivery({ P: Pshort, track, settings: short, shotOffered: true });
};

test('short pitch: straight ball into the pad is OUT', () => {
  const r = runShort({ release: [0.2, 2.0, 13.8], bounce: [0.02, 2.5], speed: 20, padZ: 1.2 });
  assert.ok(r.ok, r.error);
  assert.equal(r.verdict, 'OUT', r.decision.reason);
});

test('short pitch: ball bouncing over a low crate is NOT OUT', () => {
  const r = runShort({ release: [0.2, 2.0, 13.8], bounce: [0, 6], speed: 20, bounceRestitution: 0.8, padZ: 2.2 });
  assert.ok(r.ok, r.error);
  assert.equal(r.decision.wickets, 'missing', JSON.stringify(r.geometry.atStumps));
  assert.equal(r.verdict, 'NOT OUT');
});
