import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameraFromCalibration } from '../js/store/calibration.js';
import { project } from '../js/geometry/camera.js';
import { lookAtCamera } from '../js/sim/synthCamera.js';
import { DEFAULT_SETTINGS as s } from '../js/config.js';

test('normalised taps rebuild the camera at any resolution and crop', () => {
  const Wv = 1920, Hv = 1080;
  const Pv = lookAtCamera({ eye: [0, 1.7, s.pitchLength + 1], target: [0, 0.3, 0], width: Wv, height: Hv, fovDeg: 40 });
  const n = X => { const [u, v] = project(Pv, X); return [u / Wv, v / Hv]; };
  const hw = s.stumpWidth / 2;
  const cal = { points: {
    bBaseL: n([-hw, 0, 0]), bBaseR: n([hw, 0, 0]),
    bTopL: n([-hw, s.stumpHeight, 0]), bTopR: n([hw, s.stumpHeight, 0]),
    nearL: n([-hw, 0, s.pitchLength]), nearR: n([hw, 0, s.pitchLength]),
  } };
  const crop = { x: 0.3, y: 0.1, w: 0.4, h: 0.85 };
  const P = cameraFromCalibration(cal, s, 400, 425, crop);
  const X = [0.1, 0.5, 3];
  const [u, v] = n(X);
  const expected = [((u - crop.x) / crop.w) * 400, ((v - crop.y) / crop.h) * 425];
  const got = project(P, X);
  assert.ok(Math.hypot(got[0] - expected[0], got[1] - expected[1]) < 1e-3);
});
