import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookAtCamera } from '../js/sim/synthCamera.js';
import { buildCamera, project, cameraCenter, pixelToGround, apparentRadius } from '../js/geometry/camera.js';

const L = 20.12, W = 0.2286, H = 0.711;
const P0 = lookAtCamera({ eye: [0.1, 1.7, L + 1.2], target: [0, 0.4, 0], width: 1280, height: 720 });

function calib(P) {
  const g = (x, z) => ({ world: [x, z], img: project(P, [x, 0, z]) });
  const v = (x, y, z) => ({ world: [x, y, z], img: project(P, [x, y, z]) });
  return buildCamera(
    [g(-W / 2, 0), g(W / 2, 0), g(-W / 2, L), g(W / 2, L)],
    [v(-W / 2, H, 0), v(W / 2, H, 0)],
  );
}

test('synthetic camera sees the batter stumps in frame', () => {
  const p = project(P0, [0, 0, 0]);
  assert.ok(p[0] > 0 && p[0] < 1280 && p[1] > 0 && p[1] < 720);
});

test('rebuilt camera reprojects arbitrary 3D points', () => {
  const P = calib(P0);
  for (const X of [[0.3, 0.5, 3], [-0.4, 1.2, 8], [0, 0.05, 0.5]]) {
    const a = project(P0, X), b = project(P, X);
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-4, `${X}`);
  }
});

test('camera centre is recovered', () => {
  const c = cameraCenter(calib(P0));
  [0.1, 1.7, L + 1.2].forEach((v, i) => assert.ok(Math.abs(c[i] - v) < 1e-4));
});

test('pixel to ground inverts projection', () => {
  const P = calib(P0);
  const g = pixelToGround(P, project(P0, [0.25, 0, 4]));
  assert.ok(Math.abs(g[0] - 0.25) < 1e-6 && Math.abs(g[1]) < 1e-9 && Math.abs(g[2] - 4) < 1e-6);
});

test('apparent ball radius shrinks with distance', () => {
  const P = calib(P0);
  const near = apparentRadius(P, [0, 1, 15], 0.036);
  const far = apparentRadius(P, [0, 1, 1], 0.036);
  assert.ok(near > far && far > 1);
});
