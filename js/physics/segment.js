// Split a 2D image track into pre-bounce / post-bounce / post-impact parts.
import { polyResidual, polyfit, polyval } from '../math/polyfit.js';

/**
 * Find the bounce in an image track by testing every split point and fitting
 * a parabola to image-y on each side. A bounce shows up as a sharp kink where
 * the ball stops moving down the screen and starts rising.
 *
 * @param {Array<{t:number,x:number,y:number}>} pts sorted by time
 * @returns {{index:number|null, score:number}} index = first post-bounce point
 */
export function findBounce(pts, { minSide = 2, window = 6 } = {}) {
  const n = pts.length;
  if (n < 2 * minSide + 1) return { index: null, score: 0 };
  const ts = pts.map(p => p.t), ys = pts.map(p => p.y);
  // Perspective makes the whole track far from a parabola, so compare
  // fits only on a local window around each candidate split.
  let best = { index: null, sse: Infinity, ratio: 0 };
  for (let k = minSide; k <= n - minSide; k++) {
    const lo = Math.max(0, k - window), hi = Math.min(n, k + window);
    const a = polyResidual(ts.slice(lo, k), ys.slice(lo, k), 2);
    const b = polyResidual(ts.slice(k, hi), ys.slice(k, hi), 2);
    if (!a.c || !b.c) continue;
    // Image y grows downward. Before the bounce the ball moves down the
    // screen faster than after it, so the slope must drop at the split.
    const tk = (ts[k - 1] + ts[k]) / 2;
    const slopeA = a.c[1] + 2 * a.c[2] * tk;
    const slopeB = b.c[1] + 2 * b.c[2] * tk;
    if (slopeB >= slopeA) continue;
    // The bounce is the lowest point on screen in its neighbourhood.
    const yk = Math.max(ys[k - 1], ys[k]);
    if (yk < Math.max(...ys.slice(lo, hi)) - 2) continue;
    const sse = a.sse + b.sse;
    const single = polyResidual(ts.slice(lo, hi), ys.slice(lo, hi), 2).sse;
    const noise = Math.max(sse, (hi - lo) * 0.25); // ~0.5 px floor
    const ratio = single / noise;
    if (ratio > best.ratio) best = { index: k, sse, ratio };
  }
  if (best.index === null) return { index: null, score: 0 };
  const score = best.ratio;
  // Require the split to explain the data much better than one parabola.
  return score > 4 ? { index: best.index, score } : { index: null, score };
}

/**
 * Find where the ball hits the batter (pad/body/bat): the strongest change
 * point in the 2D image motion after `from`. If the motion stays smooth the
 * ball was tracked right up to the pad (or got hidden), so the impact is
 * just after the last point. Returns the index of the first post-impact
 * point, or pts.length if none.
 */
export function findImpact(pts, from = 0, { windowSec = 0.18, minBefore = 2, threshold = 6 } = {}) {
  const n = pts.length;
  const window = Math.max(5, Math.round(windowSec / medianStep(pts)));
  const fit2 = (lo, hi, deg) => {
    const seg = pts.slice(lo, hi), ts = seg.map(p => p.t);
    return polyResidual(ts, seg.map(p => p.x), deg).sse + polyResidual(ts, seg.map(p => p.y), deg).sse;
  };
  let best = { k: n, ratio: 0 };
  for (let k = from + minBefore; k <= n - 2; k++) {
    const lo = Math.max(from, k - window), hi = Math.min(n, k + window);
    const before = fit2(lo, k, k - lo >= 5 ? 2 : 1);
    const after = fit2(k, hi, hi - k >= 5 ? 2 : 1);
    const single = fit2(lo, hi, 2);
    const noise = Math.max(before + after, (hi - lo) * 0.5);
    const ratio = single / noise;
    if (ratio > best.ratio) best = { k, ratio };
  }
  if (best.ratio < threshold) return n;
  return refineImpact(pts, from, best.k);
}

/**
 * Change-point search tends to land a frame or two late because a parabola
 * can partly absorb the kink. Walk backwards while the point just before the
 * split is already off the extrapolation of the points before it.
 */
function refineImpact(pts, from, k) {
  const predictErr = j => {
    const lo = Math.max(from, j - 6);
    const seg = pts.slice(lo, j);
    if (seg.length < 3) return { err: 0, rms: Infinity };
    const ts = seg.map(p => p.t), deg = seg.length >= 5 ? 2 : 1;
    const cx = polyfit(ts, seg.map(p => p.x), deg), cy = polyfit(ts, seg.map(p => p.y), deg);
    const off = p => Math.hypot(polyval(cx, p.t) - p.x, polyval(cy, p.t) - p.y);
    const rms = Math.sqrt(seg.reduce((s, p) => s + off(p) ** 2, 0) / seg.length);
    return { err: off(pts[j]), rms };
  };
  let j = k;
  while (j - 1 >= from + 3) {
    const { err, rms } = predictErr(j - 1);
    const sigma = Math.max(1, rms * 1.5);
    if (err > 3 * sigma) j--; else break;
  }
  return j;
}

/** Median time between consecutive points (frame period). */
export function medianStep(pts) {
  const d = [];
  for (let i = 1; i < pts.length; i++) d.push(pts[i].t - pts[i - 1].t);
  if (!d.length) return 1 / 30;
  d.sort((a, b) => a - b);
  return d[d.length >> 1] || 1 / 30;
}

/**
 * Remove isolated bad detections before segmentation. A point is dropped
 * only if it disagrees with BOTH the extrapolation of the points before it
 * and of the points after it — a genuine kink (bounce, impact) always agrees
 * with one side, so it survives.
 * @returns {{pts:Array, removed:Array}}
 */
export function cleanTrack(pts, { side = 4, tolPx = 4 } = {}) {
  const extrap = (seg, t) => {
    if (seg.length < 3) return null;
    const ts = seg.map(p => p.t), deg = seg.length >= 4 ? 2 : 1;
    const cx = polyfit(ts, seg.map(p => p.x), deg), cy = polyfit(ts, seg.map(p => p.y), deg);
    return cx && cy ? [polyval(cx, t), polyval(cy, t)] : null;
  };
  const flags = pts.map((p, i) => {
    const L = extrap(pts.slice(Math.max(0, i - side), i), p.t);
    const R = extrap(pts.slice(i + 1, i + 1 + side), p.t);
    const tol = Math.max(tolPx, 1.5 * (p.r || 0));
    const e = q => (q ? Math.hypot(q[0] - p.x, q[1] - p.y) : Infinity);
    const m = Math.min(e(L), e(R));
    if (!Number.isFinite(m)) return false;
    return L && R ? m > tol : m > 2 * tol;
  });
  // Consecutive disagreeing points mean something really happened there
  // (bounce and pad a frame apart): keep them, drop only isolated ones.
  const keep = [], removed = [];
  pts.forEach((p, i) => {
    const isolated = flags[i] && !flags[i - 1] && !flags[i + 1];
    (isolated ? removed : keep).push(p);
  });
  return { pts: keep, removed };
}
