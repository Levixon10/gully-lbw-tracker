// Fit a 3D ballistic path (with bounce) to the 2D image track by minimising
// reprojection error, with soft physical priors to keep it sensible.
import { bounceModel, fullTossModel } from './trajectory.js';
import { levenbergMarquardt } from '../math/lm.js';
import { project, pixelRay, rayAtPlane, pixelToGround, apparentRadius, cameraCenter, depthFromRadius } from '../geometry/camera.js';
import { GRAVITY } from '../config.js';

const PIXEL_SIGMA = 1.0;
const HUBER_PX = 2.0;

/**
 * Huber-ise a residual: squares of the result sum to the Huber loss, so
 * biased detections (ball over the stumps, half-hidden by a pad) pull the
 * fit linearly instead of quadratically.
 */
function huber(r, c = HUBER_PX) {
  const a = Math.abs(r);
  return a <= c ? r : Math.sign(r) * Math.sqrt(2 * c * a - c * c);
}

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

function initBounce(P, pts, k, R, pitchLength, speed = 22) {
  const tb = (pts[k - 1].t + pts[k].t) / 2;
  const near = pts[k - 1].y > pts[k].y ? pts[k - 1] : pts[k];
  const g = pixelToGround(P, [near.x, near.y + (near.r || 0)]) || [0, 0, pitchLength / 3];
  const B = [g[0], R, g[2]];
  const first = pts[0], last = pts[pts.length - 1];
  const zFirst = Math.min(pitchLength + 0.5, B[2] + speed * (tb - first.t));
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
export function fitTrajectory({ P, pts, bounceIndex, R, pitchLength, maxIter = 200, speeds = [22, 14, 32] }) {
  const C = cameraCenter(P);
  // One point after the bounce is enough when the physical priors hold it.
  const isBounce = bounceIndex !== null && bounceIndex !== undefined && bounceIndex >= 2 && bounceIndex <= pts.length - 1;
  const t0 = pts[0].t;
  const model = isBounce ? bounceModel(R) : fullTossModel(t0);
  const nPre = isBounce ? bounceIndex : 0;

  const residuals = p => {
    const res = [];
    for (const pt of pts) {
      const X = model.position(p, pt.t);
      const px = project(P, X);
      if (!px) { res.push(1e3, 1e3); continue; }
      res.push(huber((px[0] - pt.x) / PIXEL_SIGMA), huber((px[1] - pt.y) / PIXEL_SIGMA));
      // Stay physical: over the pitch, above the ground.
      res.push(Math.max(0, X[2] - (pitchLength + 2)) / 0.3, Math.max(0, -2 - X[2]) / 0.3, Math.max(0, R * 0.5 - X[1]) / 0.05);
      if (pt.r >= 1.5) {
        // Apparent size is a weak depth cue: tiny or blurred balls lie.
        const rp = apparentRadius(P, X, R, C);
        res.push((rp - pt.r) / Math.max(1, 0.35 * pt.r));
      }
    }
    if (isBounce) {
      const [, bz, , ux, uy, uz, vx, vy, vz] = p;
      res.push((vz / uz - 0.88) / 0.1);                  // ball keeps most of its pace
      res.push((vx - ux) / 1.2);                         // seam/spin moves it only a little sideways
      res.push((vy / Math.max(0.1, -uy) - 0.55) / 0.35);  // and bounces up
      if (nPre < 3) res.push((uz + 22) / 8);             // typical gully pace
      res.push(Math.max(0, bz - pitchLength) / 0.2);     // pitches on the pitch
    } else {
      res.push((p[5] + 22) / 10);
    }
    return res;
  };

  // Multi-start over plausible paces: a single start can settle in a wrong
  // depth (the camera looks straight down the line of flight).
  const starts = isBounce
    ? speeds.map(v => initBounce(P, pts, bounceIndex, R, pitchLength, v))
    : [initFullToss(P, pts, R)];
  let fit = null;
  for (const p0 of starts) {
    const f = levenbergMarquardt(residuals, p0, { maxIter });
    if (!fit || f.cost < fit.cost) fit = f;
  }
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

/** Does a fitted bounce look like a real one (pace kept, sensible rebound, modest seam)? */
export function physicalBounce([, , , ux, uy, uz, vx, vy, vz]) {
  const pace = vz / uz;
  const rebound = vy / Math.max(0.1, -uy);
  return pace > 0.65 && pace < 1.05 && rebound > 0.2 && rebound < 1.1 && Math.abs(vx - ux) < 2.5;
}

/**
 * Find the impact with the physics model: for each candidate frame where the
 * ball is near the batter, fit a flight path (with its own bounce) to the
 * points before it and check whether the next two points leave that path.
 * Works even when the pad is hit a frame or two after pitching (yorkers),
 * where a purely 2D change-point test has too little to go on.
 *
 * @param {(p)=>boolean} isNear is a track point near enough to the batter to be the impact
 * @param {(head)=>number|null} bounceOf bounce index finder for a track prefix
 */
export function scanImpact3d({ P, pts, R, pitchLength, isNear = () => true, bounceOf, minHead = 6, debug = null }) {
  let knownBounce = null; // a bounce this scan has already confirmed
  for (let k = minHead; k < pts.length - 1; k++) {
    if (!isNear(pts[k])) continue;
    const head = pts.slice(0, k);
    const found = bounceOf ? bounceOf(head) : null;
    const b = found ?? (knownBounce !== null && knownBounce < k ? knownBounce : null);
    const f = fitTrajectory({ P, pts: head, bounceIndex: b, R, pitchLength, maxIter: 80, speeds: [22] });
    const sorted = f.pixelErrors.slice().sort((a, c) => a - c);
    const med = sorted[sorted.length >> 1];
    const tol = Math.max(4, 4 * med);
    const err = q => {
      const px = project(P, f.model.position(f.params, q.t));
      return px ? Math.hypot(px[0] - q.x, px[1] - q.y) : Infinity;
    };
    if (!(err(pts[k]) > tol && err(pts[k + 1]) > tol)) continue;
    debug?.({ k, t: pts[k].t, b, tol, e1: err(pts[k]), e2: err(pts[k + 1]) });
    // Prediction broke, but maybe only because the path was poorly pinned
    // down (e.g. seam movement just after pitching). If the next points can
    // be absorbed into the same flight path, it was not an impact.
    if (b !== null && k + 3 <= pts.length) {
      // the bounce frame itself is only known to +-1 frame
      const absorbed = [b, b + 1, b - 1].some(bi => {
        if (bi < 2 || bi > k + 1) return false;
        const g = fitTrajectory({ P, pts: pts.slice(0, k + 3), bounceIndex: bi, R, pitchLength, maxIter: 80, speeds: [22] });
        return g.isBounce && g.pixelErrors.slice(k).every(e => e < tol) && physicalBounce(g.params);
      });
      if (absorbed) continue;
    }
    // The path broke. Was it just the ball pitching? Try a bounce right here.
    if (b === null) { // no bounce yet: a break may just be the ball pitching
      let isPitch = false;
      // a small wobble before pitching is not an impact either
      if (k + 3 <= pts.length) {
        const g = fitTrajectory({ P, pts: pts.slice(0, k + 3), bounceIndex: null, R, pitchLength, maxIter: 80, speeds: [22] });
        if (g.pixelErrors.slice(k).every(e => e < tol)) continue;
      }
      // the ball may be about to pitch: try a bounce over the next few frames
      for (const bi of [k, k + 1, k + 2, k + 3]) {
        if (bi + 2 > pts.length) continue;
        const g = fitTrajectory({ P, pts: pts.slice(0, bi + 2), bounceIndex: bi, R, pitchLength, maxIter: 80, speeds: [22] });
        const tail = g.pixelErrors.slice(k);
        const gs = g.pixelErrors.slice(0, k).sort((a, c) => a - c);
        const gTol = Math.max(4, 4 * gs[gs.length >> 1]);
        // With only two points after it, a "bounce" fits almost anything (the
        // pad deflection included), so it must also look like a real bounce.
        if (tail.every(e => e < gTol) && g.isBounce && physicalBounce(g.params)) { knownBounce = bi; isPitch = true; break; }
      }
      if (isPitch) continue; // just pitched: keep looking for the pad
    }
    return k;
  }
  return pts.length;
}
