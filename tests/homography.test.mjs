import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitHomography, applyHomography, invertHomography } from '../js/math/homography.js';

const near = (p, q, eps = 1e-6) =>
  assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < eps, `${p} vs ${q}`);

test('recovers a known homography from 4 points', () => {
  const H = [[1.2, 0.1, 30], [0.05, 0.9, -10], [0.001, 0.0005, 1]];
  const src = [[0, 0], [100, 0], [100, 50], [0, 50]];
  const dst = src.map(p => applyHomography(H, p));
  const est = fitHomography(src, dst);
  near(applyHomography(est, [37, 21]), applyHomography(H, [37, 21]));
});

test('inverse homography round-trips points', () => {
  const src = [[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0.2]];
  const dst = [[10, 10], [200, 15], [180, 300], [20, 280], [105, 70]];
  const H = fitHomography(src, dst);
  const Hi = invertHomography(H);
  near(applyHomography(Hi, applyHomography(H, [0.3, 0.7])), [0.3, 0.7], 1e-6);
});

test('throws with too few points', () => {
  assert.throws(() => fitHomography([[0, 0]], [[1, 1]]));
});
