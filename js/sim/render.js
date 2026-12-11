// Render synthetic camera frames of a delivery (for tests and demo mode).
import { project, apparentRadius, cameraCenter } from '../geometry/camera.js';
import { truePosition, rng } from './delivery.js';

function fillDisc(img, cx, cy, r, [R, G, B]) {
  const { data, width, height } = img;
  const x0 = Math.max(0, Math.floor(cx - r - 1)), x1 = Math.min(width - 1, Math.ceil(cx + r + 1));
  const y0 = Math.max(0, Math.floor(cy - r - 1)), y1 = Math.min(height - 1, Math.ceil(cy + r + 1));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    const a = Math.max(0, Math.min(1, r + 0.5 - d));
    if (!a) continue;
    const i = (y * width + x) * 4;
    data[i] = data[i] * (1 - a) + R * a;
    data[i + 1] = data[i + 1] * (1 - a) + G * a;
    data[i + 2] = data[i + 2] * (1 - a) + B * a;
  }
}

function fillRect(img, x0, y0, x1, y1, col) {
  const { data, width, height } = img;
  for (let y = Math.max(0, y0 | 0); y < Math.min(height, y1); y++)
    for (let x = Math.max(0, x0 | 0); x < Math.min(width, x1); x++) {
      const i = (y * width + x) * 4;
      data[i] = col[0]; data[i + 1] = col[1]; data[i + 2] = col[2];
    }
}

/** Static scene: sky, grass, pitch strip and the batter's stumps. */
export function renderBackground(P, width, height, settings) {
  const data = new Uint8ClampedArray(width * height * 4);
  const img = { data, width, height };
  const horizon = project(P, [0, 0, 400])?.[1] ?? height * 0.3;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    const sky = y < horizon;
    data[i] = sky ? 170 : 70 + (y % 7); data[i + 1] = sky ? 200 : 120 + (x % 5); data[i + 2] = sky ? 235 : 60; data[i + 3] = 255;
  }
  // pitch strip: fill each row between the projected pitch edges
  const L = settings.pitchLength;
  for (let y = Math.ceil(horizon) + 1; y < height; y++) {
    let x0 = Infinity, x1 = -Infinity;
    for (const [a, b] of [[[-1.5, 0, -1.5], [-1.5, 0, L + 0.6]], [[1.5, 0, -1.5], [1.5, 0, L + 0.6]]]) {
      const p = project(P, a), q = project(P, b);
      if (!p || !q || (y - p[1]) * (y - q[1]) > 0) continue;
      const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    }
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(width, x1); x++) {
      const i = (y * width + x) * 4;
      data[i] = 196 + (x * 7 % 9); data[i + 1] = 176 + (y % 5); data[i + 2] = 120;
    }
  }
  // stumps at the batter's end
  const half = settings.stumpWidth / 2;
  for (const sx of [-half + 0.017, 0, half - 0.017]) {
    const b = project(P, [sx, 0, 0]), t = project(P, [sx, settings.stumpHeight, 0]);
    const w = Math.max(1, apparentRadius(P, [sx, 0.3, 0], 0.018));
    fillRect(img, b[0] - w, t[1], b[0] + w, b[1], [235, 225, 200]);
  }
  return img;
}

/**
 * Frames of a delivery as ImageData-like objects with timestamps.
 * A "bowler" block runs in and moves away to add realistic distraction.
 */
export function renderDelivery(d, P, { width = 480, height = 270, fps = 60, settings, ballColour = [230, 230, 60], noise = 6, seed = 3 } = {}) {
  const bg = renderBackground(P, width, height, settings);
  const rand = rng(seed);
  const C = cameraCenter(P);
  const frames = [];
  const tEnd = d.tPad + 0.3;
  for (let k = -6; k * (1 / fps) <= tEnd; k++) {
    const t = k / fps;
    const img = { data: new Uint8ClampedArray(bg.data), width, height };
    // bowler: a dark block near the bottom that slides sideways after release
    const bx = width * 0.55 + Math.max(0, t) * 400, by = height * 0.55;
    fillRect(img, bx - 18, by - 60, bx + 18, height, [40, 50, 90]);
    if (t >= 0) {
      const X = truePosition(d, t);
      const p = project(P, X);
      if (p) fillDisc(img, p[0], p[1], Math.max(0.8, apparentRadius(P, X, d.R, C)), ballColour);
    }
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (rand() - 0.5) * noise;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
    }
    frames.push({ t, image: img });
  }
  return frames;
}
