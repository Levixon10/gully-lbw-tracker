// Planar homography estimation (DLT with h33 = 1) and application.
import { solve, leastSquares, inverse } from './linalg.js';

/**
 * Estimate the 3x3 homography H mapping src[i] -> dst[i].
 * Needs at least 4 point pairs (no three collinear).
 */
export function fitHomography(src, dst) {
  if (src.length < 4 || src.length !== dst.length) {
    throw new Error('fitHomography needs >= 4 matching points');
  }
  const A = [], b = [];
  for (let i = 0; i < src.length; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const h = src.length === 4 ? solve(A, b) : leastSquares(A, b);
  if (!h) throw new Error('Degenerate point configuration for homography');
  return [[h[0], h[1], h[2]], [h[3], h[4], h[5]], [h[6], h[7], 1]];
}

export function applyHomography(H, [x, y]) {
  const w = H[2][0] * x + H[2][1] * y + H[2][2];
  return [
    (H[0][0] * x + H[0][1] * y + H[0][2]) / w,
    (H[1][0] * x + H[1][1] * y + H[1][2]) / w,
  ];
}

export function invertHomography(H) {
  const inv = inverse(H);
  if (!inv) throw new Error('Homography is not invertible');
  const s = inv[2][2];
  return inv.map(row => row.map(v => v / s));
}
