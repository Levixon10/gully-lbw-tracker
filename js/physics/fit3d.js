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
      if (pt.r) {
        const rp = apparentRadius(P, X, R, C);
        res.push((rp - pt.r) / Math.max(0.6, 0.3 * pt.r));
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
 * Fit, then drop trailing points that clearly disagree with the path (they
 * are usually already deflected off the pad). Returns the fit plus how many
 * points were used.
 */
export function fitWithTrim({ P, pts, bounceIndex, R, pitchLength, maxTrim = 5 }) {
  let used = pts.slice();
  let fit = fitTrajectory({ P, pts: used, bounceIndex, R, pitchLength });
  for (let i = 0; i < maxTrim && used.length > (bounceIndex ?? 0) + 3; i++) {
    const errs = fit.pixelErrors;
    const sorted = errs.slice().sort((a, b) => a - b);
    const med = sorted[sorted.length >> 1];
    const last = errs[errs.length - 1];
    if (last <= Math.max(2.5, 3 * med)) break;
    used = used.slice(0, -1);
    fit = fitTrajectory({ P, pts: used, bounceIndex, R, pitchLength });
  }
  const sq = fit.pixelErrors.reduce((s, e) => s + e * e, 0);
  return { ...fit, used: used.length, rmsPx: Math.sqrt(sq / fit.pixelErrors.length) };
}
