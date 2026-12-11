// Turn a fitted trajectory into the three things an LBW call needs:
// where it pitched, where it hit the pad, and where it would reach the stumps.
import { timeAtZ } from '../physics/trajectory.js';
import { GRAVITY } from '../config.js';

/**
 * Follow the fitted path from the impact time to the stump plane (z = 0),
 * allowing for one more bounce if the ball would hit the ground first.
 */
export function pathToStumps(model, params, tImpact, R) {
  const start = model.position(params, tImpact);
  const v = model.velocity(params, tImpact);
  if (start[1] < R) {               // extrapolated into the ground: it pitched
    start[1] = R;
    if (v[1] < 0) { v[1] = -v[1] * 0.55; v[0] *= 0.95; v[2] *= 0.88; }
  }
  if (v[2] >= 0) return { point: null, path: [start] };     // ball not travelling to the stumps
  if (start[2] <= 0) return { point: [start[0], start[1]], path: [start] }; // already at the stumps
  const path = [];
  let [x, y, z] = start, [vx, vy, vz] = v;
  const dt = 1 / 500;
  for (let i = 0; i < 4000 && z > 0; i++) {
    path.push([x, y, z]);
    x += vx * dt; z += vz * dt;
    vy -= GRAVITY * dt; y += vy * dt;
    if (y < R && vy < 0) { y = R; vy = -vy * 0.55; vx *= 0.95; vz *= 0.88; }
  }
  // interpolate to exactly z = 0
  const prev = path[path.length - 1];
  const f = prev[2] / Math.max(1e-9, prev[2] - z);
  const point = [prev[0] + (x - prev[0]) * f, prev[1] + (y - prev[1]) * f];
  path.push([point[0], point[1], 0]);
  return { point, path };
}

/**
 * @param {object} fit result of fitWithTrim
 * @param {number} tImpact time the ball met the batter
 */
export function lbwGeometry(fit, tImpact, R) {
  let bounce = fit.model.bouncePoint(fit.params);
  let impact = fit.model.position(fit.params, tImpact);
  if (!bounce && impact[1] < R) {
    // No bounce was fitted but the path runs into the ground before the pad:
    // the ball pitched just in front of the batter (yorker on the toe).
    let a = tImpact - 1, b = tImpact;
    if (fit.model.position(fit.params, a)[1] > R) {
      for (let i = 0; i < 50; i++) {
        const m = (a + b) / 2;
        if (fit.model.position(fit.params, m)[1] > R) a = m; else b = m;
      }
      const g = fit.model.position(fit.params, (a + b) / 2);
      bounce = [g[0], 0, g[2]];
      impact = [g[0], R, g[2]];
    }
  }
  const { point, path } = pathToStumps(fit.model, fit.params, tImpact, R);
  return {
    bounceX: bounce ? bounce[0] : null,
    bounce,
    impact,
    impactX: impact[0],
    atStumps: point,
    predictedPath: path,
    predictionDistance: impact[2],
  };
}

export { timeAtZ };
