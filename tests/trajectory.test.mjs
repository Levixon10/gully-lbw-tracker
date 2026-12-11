import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bounceModel, fullTossModel, timeAtZ } from '../js/physics/trajectory.js';

const R = 0.0335;
const p = [0.05, 4, 1.0, -0.1, -3, -25, -0.2, 2.5, -22];

test('bounce model is continuous at the bounce', () => {
  const m = bounceModel(R);
  const a = m.position(p, 1 - 1e-9), b = m.position(p, 1 + 1e-9);
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-6));
  assert.ok(Math.abs(a[1] - R) < 1e-6);
});

test('ball travels towards the batter after the bounce', () => {
  const m = bounceModel(R);
  assert.ok(m.position(p, 1.1)[2] < 4);
  assert.ok(m.position(p, 0.9)[2] > 4);
});

test('timeAtZ finds the stump plane crossing', () => {
  const m = bounceModel(R);
  const t = timeAtZ(m, p, 0, 1);
  assert.ok(Math.abs(m.position(p, t)[2]) < 1e-6);
  assert.ok(Math.abs(t - (1 + 4 / 22)) < 1e-6);
});

test('full toss model follows a parabola', () => {
  const m = fullTossModel(0);
  const q = [0, 2, 18, 0, 0, -20];
  const y = m.position(q, 0.5)[1];
  assert.ok(Math.abs(y - (2 - 0.5 * 9.81 * 0.25)) < 1e-9);
});
