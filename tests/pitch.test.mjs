import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toMetres, fromMetres, nearMarks, stumpPresetId, pitchChanged, pitchSnapshot, validatePitch } from '../js/store/pitch.js';
import { migrate } from '../js/store/settings.js';
import { cameraFromCalibration } from '../js/store/calibration.js';
import { project, cameraCenter } from '../js/geometry/camera.js';
import { lookAtCamera } from '../js/sim/synthCamera.js';
import { DEFAULT_SETTINGS } from '../js/config.js';

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test('units convert to and from metres, steps use the step length', () => {
  close(toMetres(66, 'ft'), 20.1168);
  close(toMetres(22, 'yd'), 20.1168);
  close(toMetres(20, 'steps', { stepLength: 0.9 }), 18);
  close(fromMetres(18, 'steps', { stepLength: 0.9 }), 20);
  close(fromMetres(20.12, 'm'), 20.12);
});

test('near marks follow the pitch length unless custom marks are chosen', () => {
  const s = { ...DEFAULT_SETTINGS, pitchLength: 16 };
  assert.deepEqual(nearMarks(s), { distance: 16, width: s.stumpWidth });
  assert.deepEqual(nearMarks({ ...s, nearRefMode: 'custom', nearRefDistance: 10, nearRefWidth: 1 }), { distance: 10, width: 1 });
  assert.deepEqual(nearMarks({ ...s, bowlerStumpWidth: 0.3 }), { distance: 16, width: 0.3 });
});

test('old settings: default near marks become "bowler", real custom marks stay', () => {
  const d = DEFAULT_SETTINGS;
  assert.equal(migrate({ ...d, pitchLength: 17 }, { pitchLength: 17, nearRefDistance: 20.12, nearRefWidth: 0.2286 }).nearRefMode, 'bowler');
  assert.equal(migrate({ ...d }, { nearRefDistance: 12, nearRefWidth: 1 }).nearRefMode, 'custom');
  assert.equal(migrate({ ...d, nearRefMode: 'bowler' }, { nearRefMode: 'bowler', nearRefDistance: 12 }).nearRefMode, 'bowler');
});

test('stump preset detection and validation', () => {
  assert.equal(stumpPresetId(DEFAULT_SETTINGS), 'standard');
  assert.equal(stumpPresetId({ stumpWidth: 0.2032, stumpHeight: 0.686 }), 'junior');
  assert.equal(stumpPresetId({ stumpWidth: 0.3, stumpHeight: 0.5 }), 'custom');
  assert.deepEqual(validatePitch(DEFAULT_SETTINGS), []);
  assert.equal(validatePitch({ ...DEFAULT_SETTINGS, pitchLength: 2 }).length, 1);
});

test('a calibration notices when the pitch measurements change later', () => {
  const cal = { pitch: pitchSnapshot(DEFAULT_SETTINGS) };
  assert.equal(pitchChanged(cal, DEFAULT_SETTINGS), false);
  assert.equal(pitchChanged(cal, { ...DEFAULT_SETTINGS, pitchLength: 18 }), true);
  assert.equal(pitchChanged({}, DEFAULT_SETTINGS), false);
});

for (const [name, s] of [
  ['short gully pitch, crate for stumps', { ...DEFAULT_SETTINGS, pitchLength: 14.5, stumpWidth: 0.4, stumpHeight: 0.55 }],
  ['custom near marks (shoes 1 m apart, 8 m out)', { ...DEFAULT_SETTINGS, pitchLength: 17, nearRefMode: 'custom', nearRefDistance: 8, nearRefWidth: 1 }],
]) {
  test(`calibration recovers the camera on a ${name}`, () => {
    const W = 1280, H = 720, eye = [0.1, 1.6, s.pitchLength + 1.5];
    const Pv = lookAtCamera({ eye, target: [0, 0.3, 0], width: W, height: H, fovDeg: 35 });
    const n = X => { const [u, v] = project(Pv, X); return [u / W, v / H]; };
    const hw = s.stumpWidth / 2, near = nearMarks(s);
    const cal = { points: {
      bBaseL: n([-hw, 0, 0]), bBaseR: n([hw, 0, 0]),
      bTopL: n([-hw, s.stumpHeight, 0]), bTopR: n([hw, s.stumpHeight, 0]),
      nearL: n([-near.width / 2, 0, near.distance]), nearR: n([near.width / 2, 0, near.distance]),
    } };
    const P = cameraFromCalibration(cal, s, W, H);
    const C = cameraCenter(P);
    for (let i = 0; i < 3; i++) close(C[i], eye[i], 0.05);
    const X = [0.05, 0.4, s.pitchLength / 2];
    const a = project(P, X), b = project(Pv, X);
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5);
  });
}
