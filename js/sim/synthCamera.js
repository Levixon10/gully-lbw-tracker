// Build an ideal pin-hole projection matrix from a camera pose.
// Used by tests and by the in-app demo/simulator.
import { sub, normalize, cross, dot } from '../math/vec.js';

/**
 * @param {object} o
 * @param {number[]} o.eye     camera centre (world)
 * @param {number[]} o.target  point the camera looks at
 * @param {number} o.width     image width (px)
 * @param {number} o.height    image height (px)
 * @param {number} o.fovDeg    horizontal field of view
 */
export function lookAtCamera({ eye, target, width, height, fovDeg = 65 }) {
  const f = (width / 2) / Math.tan((fovDeg * Math.PI / 180) / 2);
  const cx = width / 2, cy = height / 2;
  const fwd = normalize(sub(target, eye));
  // image x to the right, image y downward
  const right = normalize(cross(fwd, [0, 1, 0]));
  const down = cross(fwd, right);
  const R = [right, down, fwd];
  const t = R.map(r => -dot(r, eye));
  const K = [[f, 0, cx], [0, f, cy], [0, 0, 1]];
  const Rt = R.map((r, i) => [...r, t[i]]);
  return K.map(krow => [0, 1, 2, 3].map(j => krow.reduce((s, k, i) => s + k * Rt[i][j], 0)));
}
