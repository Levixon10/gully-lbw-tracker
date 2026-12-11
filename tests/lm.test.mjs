import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levenbergMarquardt } from '../js/math/lm.js';

test('fits an exponential decay', () => {
  const xs = Array.from({ length: 20 }, (_, i) => i * 0.25);
  const ys = xs.map(x => 3 * Math.exp(-0.7 * x) + 0.5);
  const res = levenbergMarquardt(([a, k, c]) => xs.map((x, i) => a * Math.exp(-k * x) + c - ys[i]), [1, 0.1, 0]);
  assert.ok(Math.abs(res.params[0] - 3) < 1e-4);
  assert.ok(Math.abs(res.params[1] - 0.7) < 1e-4);
  assert.ok(Math.abs(res.params[2] - 0.5) < 1e-4);
});

test('reports covariance for noisy line fit', () => {
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  const xs = Array.from({ length: 50 }, (_, i) => i);
  const ys = xs.map(x => 2 * x + 1 + rnd());
  const res = levenbergMarquardt(([m, c]) => xs.map((x, i) => m * x + c - ys[i]), [0, 0]);
  assert.ok(res.covariance);
  assert.ok(res.covariance[0][0] > 0 && res.covariance[0][0] < 1e-3);
  assert.ok(Math.abs(res.params[0] - 2) < 0.02);
});
