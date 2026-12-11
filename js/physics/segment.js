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
export function findBounce(pts, { minSide = 2 } = {}) {
  const n = pts.length;
  if (n < 2 * minSide + 1) return { index: null, score: 0 };
  const ts = pts.map(p => p.t), ys = pts.map(p => p.y);
  const single = polyResidual(ts, ys, 2).sse;
  let best = { index: null, sse: Infinity };
  for (let k = minSide; k <= n - minSide; k++) {
    const a = polyResidual(ts.slice(0, k), ys.slice(0, k), 2);
    const b = polyResidual(ts.slice(k), ys.slice(k), 2);
    if (!a.c || !b.c) continue;
    // Image y grows downward. Before the bounce the ball moves down the
    // screen faster than after it, so the slope must drop at the split.
    const tk = (ts[k - 1] + ts[k]) / 2;
    const slopeA = a.c[1] + 2 * a.c[2] * tk;
    const slopeB = b.c[1] + 2 * b.c[2] * tk;
    if (slopeB >= slopeA) continue;
    const sse = a.sse + b.sse;
    if (sse < best.sse) best = { index: k, sse };
  }
  if (best.index === null) return { index: null, score: 0 };
  const noise = Math.max(best.sse, n * 0.25); // ~0.5 px floor
  const score = single / noise;
  // Require the split to explain the data much better than one parabola.
  return score > 4 ? { index: best.index, score } : { index: null, score };
}

/**
 * Find where the ball hits the batter (pad/body/bat): the first point after
 * `from` that departs from a smooth extrapolation of the earlier points.
 * Returns the index of the first post-impact point, or pts.length if none.
 */
export function findImpact(pts, from = 0, { tolPx = 4, minFit = 3 } = {}) {
  for (let k = from + minFit; k < pts.length; k++) {
    const seg = pts.slice(from, k);
    const ts = seg.map(p => p.t);
    const deg = seg.length >= 4 ? 2 : 1;
    const cx = polyfit(ts, seg.map(p => p.x), deg);
    const cy = polyfit(ts, seg.map(p => p.y), deg);
    if (!cx || !cy) continue;
    const off = p => Math.hypot(polyval(cx, p.t) - p.x, polyval(cy, p.t) - p.y);
    const tol = Math.max(tolPx, (pts[k].r || 2) * 1.5);
    const e1 = off(pts[k]);
    const e2 = k + 1 < pts.length ? off(pts[k + 1]) : Infinity;
    if (e1 > tol && e2 > tol) return k;
  }
  return pts.length;
}
