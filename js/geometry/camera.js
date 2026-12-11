// Pin-hole camera model built from a ground-plane homography plus
// a couple of points with known height (the tops of the stumps).
//
// World frame (metres):
//   x : lateral, positive to the RIGHT as seen from the bowler's end
//   y : height above the ground
//   z : along the pitch, 0 at the batter's stumps, +L at the bowler's end
import { fitHomography } from '../math/homography.js';
import { leastSquares, inverse, matvec } from '../math/linalg.js';
import { sub, norm, cross, normalize, add, scale, dot } from '../math/vec.js';

/**
 * @param {Array<{world:[number,number], img:[number,number]}>} groundPts (x,z) on y=0
 * @param {Array<{world:[number,number,number], img:[number,number]}>} verticalPts (x,y,z), y>0
 * @returns {number[][]} 3x4 projection matrix P
 */
export function buildCamera(groundPts, verticalPts) {
  const H = fitHomography(groundPts.map(p => p.world), groundPts.map(p => p.img));
  const col = j => [H[0][j], H[1][j], H[2][j]];
  const hx = col(0), hz = col(1), h0 = col(2);

  const A = [], b = [];
  for (const { world: [x, y, z], img: [u, v] } of verticalPts) {
    const q = [0, 1, 2].map(i => x * hx[i] + z * hz[i] + h0[i]);
    A.push([y, 0, -u * y]); b.push(u * q[2] - q[0]);
    A.push([0, y, -v * y]); b.push(v * q[2] - q[1]);
  }
  const py = leastSquares(A, b);
  if (!py) throw new Error('Could not solve camera vertical axis');
  return [0, 1, 2].map(i => [hx[i], py[i], hz[i], h0[i]]);
}

/** Project a 3D world point. Returns null if behind the camera. */
export function project(P, [x, y, z]) {
  const w = P[2][0] * x + P[2][1] * y + P[2][2] * z + P[2][3];
  if (w <= 1e-9) return null;
  return [
    (P[0][0] * x + P[0][1] * y + P[0][2] * z + P[0][3]) / w,
    (P[1][0] * x + P[1][1] * y + P[1][2] * z + P[1][3]) / w,
  ];
}

const leftBlock = P => P.map(r => r.slice(0, 3));

/** Camera centre in world coordinates. */
export function cameraCenter(P) {
  const Mi = inverse(leftBlock(P));
  if (!Mi) throw new Error('Degenerate camera');
  return matvec(Mi, P.map(r => -r[3]));
}

/** Viewing ray through a pixel: { origin, dir } with dir pointing forward. */
export function pixelRay(P, [u, v]) {
  const M = leftBlock(P);
  const Mi = inverse(M);
  let d = matvec(Mi, [u, v, 1]);
  if (dot(M[2], d) < 0) d = scale(d, -1);
  return { origin: cameraCenter(P), dir: normalize(d) };
}

/** Intersect a pixel ray with the plane coord[axis] = value. */
export function rayAtPlane(ray, axis, value) {
  const d = ray.dir[axis];
  if (Math.abs(d) < 1e-12) return null;
  const t = (value - ray.origin[axis]) / d;
  if (t <= 0) return null;
  return add(ray.origin, scale(ray.dir, t));
}

/** Ground (y = 0) point seen at a pixel. */
export function pixelToGround(P, px) {
  return rayAtPlane(pixelRay(P, px), 1, 0);
}

/** Apparent radius in pixels of a sphere of radius R centred at X. */
export function apparentRadius(P, X, R, C = cameraCenter(P)) {
  const view = normalize(sub(X, C));
  let side = cross(view, [0, 1, 0]);
  if (norm(side) < 1e-6) side = [1, 0, 0];
  side = normalize(side);
  const a = project(P, X), b = project(P, add(X, scale(side, R)));
  if (!a || !b) return 0;
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

/**
 * Point along the viewing ray of a pixel where a sphere of radius R would
 * appear with radius r pixels. Rough: tiny balls give a noisy depth.
 */
export function depthFromRadius(P, px, r, R) {
  const ray = pixelRay(P, px);
  const C = ray.origin;
  const at = d => add(C, scale(ray.dir, d));
  let lo = 0.3, hi = 80;
  if (apparentRadius(P, at(hi), R, C) >= r) return at(hi);
  for (let i = 0; i < 50; i++) {
    const m = Math.sqrt(lo * hi);
    if (apparentRadius(P, at(m), R, C) > r) lo = m; else hi = m;
  }
  return at(Math.sqrt(lo * hi));
}
