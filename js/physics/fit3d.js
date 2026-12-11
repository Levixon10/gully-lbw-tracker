// Fit a 3D ballistic path (with bounce) to the 2D image track by minimising
// reprojection error, with soft physical priors to keep it sensible.
import { bounceModel, fullTossModel } from './trajectory.js';
import { levenbergMarquardt } from '../math/lm.js';
import { project, pixelRay, rayAtPlane, pixelToGround, apparentRadius, cameraCenter, depthFromRadius } from '../geometry/camera.js';
import { GRAVITY } from '../config.js';

const PIXEL_SIGMA = 1.0;

function pointAt(P, pt, z) {
  return rayAtPlane(pixelRay(P, [pt.x, pt.y]), 2, z);
}

/** Velocity that takes the ball from A (time ta) to B (time tb) under gravity. */
function ballisticVelocity(A, ta, B, tb) {
  const dt = tb - ta;
  return [
    (B[0] - A[0]) / dt,
    (B[1] - A[1] + 0.5 * GRAVITY * dt * dt) / dt,
    (B[2] - A[2]) / dt,
  ];
}

function initBounce(P, pts, k, R, pitchLength) {
  const tb = (pts[k - 1].t + pts[k].t) / 2;
  const near = pts[k - 1].y > pts[k].y ? pts[k - 1] : pts[k];
  const g = pixelToGround(P, [near.x, near.y + (near.r || 0)]) || [0, 0, pitchLength / 3];
  const B = [g[0], R, g[2]];
  const first = pts[0], last = pts[pts.length - 1];
  const zFirst = Math.min(pitchLength + 0.5, B[2] + 22 * (tb - first.t));
  const X0 = pointAt(P, first, zFirst) || [B[0], 1.5, zFirst];
  // velocity arriving at the bounce: from X0 at t0 to B at tb, then add g*dt
  const u0 = ballisticVelocity(X0, first.t, B, tb);
  const u = [u0[0], u0[1] - GRAVITY * (tb - first.t), u0[2]];
  const zLast = Math.max(0.2, B[2] + 0.88 * u[2] * (last.t - tb));
  const X1 = pointAt(P, last, zLast) || [B[0], 0.5, zLast];
  const v = ballisticVelocity(B, tb, X1, last.t);
  return [B[0], B[2], tb, ...u, ...v];
}

function initFullToss(P, pts, R) {
  const first = pts[0], last = pts[pts.length - 1];
  const A = depthFromRadius(P, [first.x, first.y], first.r || 3, R);
  const B = depthFromRadius(P, [last.x, last.y], last.r || 2, R);
  const v = ballisticVelocity(A, first.t, B, last.t);
  return [...A, ...v];
}

/**
 * @param {object} o
 * @param {number[][]} o.P camera
 * @param {Array<{t,x,y,r}>} o.pts track points up to (not including) impact
 * @param {number|null} o.bounceIndex first post-bounce index, or null for a full toss
 * @param {number} o.R ball radius
 * @param {number} o.pitchLength
 */
export function fitTrajectory({ P, pts, bounceIndex, R, pitchLength }) {
  const C = cameraCenter(P);
  const isBounce = bounceIndex !== null && bounceIndex >= 2 && bounceIndex <= pts.length - 2;
  const t0 = pts[0].t;
  const model = isBounce ? bounceModel(R) : fullTossModel(t0);
  const p0 = isBounce ? initBounce(P, pts, bounceIndex, R, pitchLength) : initFullToss(P, pts, R);
  const nPre = isBounce ? bounceIndex : 0;

  const residuals = p => {
    const res = [];
    for (const pt of pts) {
      const X = model.position(p, pt.t);
      const px = project(P, X);
      if (!px) { res.push(1e3, 1e3); continue; }
      res.push((px[0] - pt.x) / PIXEL_SIGMA, (px[1] - pt.y) / PIXEL_SIGMA);
      if (pt.r >= 1.5) {
        // Apparent size is a weak depth cue: tiny or blurred balls lie.
        const rp = apparentRadius(P, X, R, C);
        res.push((rp - pt.r) / Math.max(1, 0.35 * pt.r));
      }
    }
    if (isBounce) {
      const [, bz, , , uy, uz, , vy, vz] = p;
      res.push((vz / uz - 0.88) / 0.1);                  // ball keeps most of its pace
      res.push((vy / Math.max(0.1, -uy) - 0.55) / 0.35);  // and bounces up
      if (nPre < 3) res.push((uz + 22) / 8);             // typical gully pace
      res.push(Math.max(0, bz - pitchLength) / 0.2);     // pitches on the pitch
    } else {
      res.push((p[5] + 22) / 10);
    }
    return res;
  };

  const fit = levenbergMarquardt(residuals, p0, { maxIter: 200 });
  const pixelErrors = pts.map(pt => {
    const px = project(P, model.position(fit.params, pt.t));
    return px ? Math.hypot(px[0] - pt.x, px[1] - pt.y) : Infinity;
  });
  return { model, params: fit.params, covariance: fit.covariance, pixelErrors, isBounce, iterations: fit.iterations };
}

/**
 * Fit robustly:
 *  1. drop isolated outliers anywhere (false detections, e.g. the bowler's
 *     hand at release or a shadow),
 *  2. drop trailing points that disagree with the path (usually already
 *     deflected off the pad).
 * Returns the fit plus how many of the leading points were kept.
 */
export function fitWithTrim({ P, pts, bounceIndex, R, pitchLength, maxTrim = 4, maxOutliers = 4 }) {
  let used = pts.slice();
  let bIdx = bounceIndex;
  let fit = fitTrajectory({ P, pts: used, bounceIndex: bIdx, R, pitchLength });
  const medianErr = errs => { const s = errs.slice().sort((a, b) => a - b); return s[s.length >> 1]; };

  for (let i = 0; i < maxOutliers && used.length > 8; i++) {
    const errs = fit.pixelErrors;
    const med = medianErr(errs);
    let worst = 0;
    errs.forEach((e, k) => { if (e > errs[worst]) worst = k; });
    if (errs[worst] <= Math.max(4, 5 * med)) break;
    used = used.filter((_, k) => k !== worst);
    if (bIdx !== null && worst < bIdx) bIdx--;
    fit = fitTrajectory({ P, pts: used, bounceIndex: bIdx, R, pitchLength });
  }

  // Trailing points: try trimming 0..maxTrim of them and keep the version
  // whose per-degree-of-freedom error is lowest (slight bias to keep points).
  const sigma2 = (f, n) => f.pixelErrors.reduce((s, e) => s + e * e, 0) / Math.max(1, 2 * n - f.model.nParams);
  let best = { fit, used, score: sigma2(fit, used.length) };
  for (let j = 1; j <= maxTrim && used.length - j > (bIdx ?? 0) + 3; j++) {
    const u = used.slice(0, -j);
    const f = fitTrajectory({ P, pts: u, bounceIndex: bIdx, R, pitchLength });
    const score = sigma2(f, u.length) * (1 + 0.08 * j);
    if (score < best.score) best = { fit: f, used: u, score };
  }
  fit = best.fit; used = best.used;
  const sq = fit.pixelErrors.reduce((s, e) => s + e * e, 0);
  return { ...fit, usedPoints: used, used: used.length, bounceIndex: bIdx, rmsPx: Math.sqrt(sq / fit.pixelErrors.length) };
}

/**
 * Find the impact with the physics model: fit the path to the points before
 * each candidate frame and check whether the next two points leave it. This
 * catches impacts that come only a frame or two after the bounce (yorkers),
 * where a purely 2D change-point test has too little to go on.
 * Scans from just after the bounce up to `upTo` (exclusive).
 */
export function scanImpact3d({ P, pts, bounceIndex, R, pitchLength, upTo = pts.length }) {
  const start = Math.max((bounceIndex ?? 0) + 2, 6);
  for (let k = start; k < Math.min(upTo, pts.length - 1); k++) {
    const head = pts.slice(0, k);
    const f = fitTrajectory({ P, pts: head, bounceIndex: bounceIndex !== null && bounceIndex < k - 1 ? bounceIndex : null, R, pitchLength });
    const sorted = f.pixelErrors.slice().sort((a, b) => a - b);
    const med = sorted[sorted.length >> 1];
    const tol = Math.max(4, 4 * med);
    const err = q => {
      const px = project(P, f.model.position(f.params, q.t));
      return px ? Math.hypot(px[0] - q.x, px[1] - q.y) : Infinity;
    };
    if (err(pts[k]) > tol && err(pts[k + 1]) > tol) return k;
  }
  return Math.min(upTo, pts.length);
}
