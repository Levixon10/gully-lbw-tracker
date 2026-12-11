import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitWithTrim } from '../js/physics/fit3d.js';
import { timeAtZ } from '../js/physics/trajectory.js';
import { findBounce, findImpact } from '../js/physics/segment.js';
import { makeDelivery, observe } from '../js/sim/delivery.js';
import { standardCamera, L } from './helpers.mjs';

const { P } = standardCamera();

function run(opts, fps = 60, seed = 3) {
  const d = makeDelivery(opts);
  const pts = observe(d, P, { fps, seed });
  const b = findBounce(pts.filter(p => p.t <= d.tPad)).index;
  const k = findImpact(pts, b ?? 0);
  const fit = fitWithTrim({ P, pts: pts.slice(0, k), bounceIndex: b, R: d.R, pitchLength: L });
  return { d, fit };
}

test('recovers the bounce point on the pitch', () => {
  const { fit } = run({ bounce: [0.1, 5.5] });
  assert.ok(fit.isBounce);
  assert.ok(Math.abs(fit.params[0] - 0.1) < 0.05, `bx ${fit.params[0]}`);
  assert.ok(Math.abs(fit.params[1] - 5.5) < 0.3, `bz ${fit.params[1]}`);
});

test('predicts where the ball crosses the stumps', () => {
  const { d, fit } = run({ bounce: [0.15, 5], sideways: -0.6 });
  const tTrue = timeAtZ(d.model, d.params, 0, d.tBounce);
  const truth = d.model.position(d.params, tTrue);
  const t = timeAtZ(fit.model, fit.params, 0, fit.params[2]);
  const est = fit.model.position(fit.params, t);
  assert.ok(Math.abs(est[0] - truth[0]) < 0.04, `x ${est[0]} vs ${truth[0]}`);
  assert.ok(Math.abs(est[1] - truth[1]) < 0.08, `y ${est[1]} vs ${truth[1]}`);
});

test('reprojection error is near the pixel noise', () => {
  const { fit } = run({ bounce: [0, 6] });
  assert.ok(fit.rmsPx < 2, `rms ${fit.rmsPx}`);
});

test('works at 30 fps', () => {
  const { d, fit } = run({ bounce: [-0.05, 4.5] }, 30, 5);
  const truth = d.model.position(d.params, timeAtZ(d.model, d.params, 0, d.tBounce));
  const est = fit.model.position(fit.params, timeAtZ(fit.model, fit.params, 0, fit.params[2]));
  assert.ok(Math.abs(est[0] - truth[0]) < 0.06, `x ${est[0]} vs ${truth[0]}`);
  assert.ok(Math.abs(est[1] - truth[1]) < 0.12, `y ${est[1]} vs ${truth[1]}`);
});
