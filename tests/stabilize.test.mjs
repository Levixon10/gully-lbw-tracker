import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateShift } from '../js/capture/stabilize.js';

function texture(w, h, ox = 0, oy = 0) {
  const a = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x - ox, Y = y - oy;
    a[y * w + x] = 128 + 60 * Math.sin(X * 0.37) * Math.cos(Y * 0.23) + 40 * Math.sin((X + 2 * Y) * 0.11);
  }
  return a;
}

test('finds an integer shift', () => {
  const w = 160, h = 90;
  const s = estimateShift(texture(w, h), texture(w, h, 3, -2), w, h);
  assert.ok(Math.abs(s.dx - 3) < 0.3 && Math.abs(s.dy + 2) < 0.3, JSON.stringify(s));
});

test('no shift for identical frames', () => {
  const w = 160, h = 90, t = texture(w, h);
  const s = estimateShift(t, t, w, h);
  assert.ok(Math.abs(s.dx) < 0.5 && Math.abs(s.dy) < 0.5, JSON.stringify(s));
});
