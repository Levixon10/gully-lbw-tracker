// Ballistic ball model with an optional single bounce.
//
// Bounce model parameters:
//   [bx, bz, tb, ux, uy, uz, vx, vy, vz]
//   B = (bx, R, bz) is the ball centre at the bounce, at time tb.
//   u = velocity arriving at the bounce, v = velocity leaving it.
// Full-toss model parameters:
//   [x0, y0, z0, vx, vy, vz] at reference time t0 (no bounce).
import { GRAVITY } from '../config.js';

export function bounceModel(R) {
  return {
    kind: 'bounce',
    nParams: 9,
    position(p, t) {
      const [bx, bz, tb, ux, uy, uz, vx, vy, vz] = p;
      const dt = t - tb;
      const pre = dt < 0;
      const ax = pre ? ux : vx, ay = pre ? uy : vy, az = pre ? uz : vz;
      return [bx + ax * dt, R + ay * dt - 0.5 * GRAVITY * dt * dt, bz + az * dt];
    },
    velocity(p, t) {
      const [, , tb, ux, uy, uz, vx, vy, vz] = p;
      const dt = t - tb;
      return dt < 0 ? [ux, uy - GRAVITY * dt, uz] : [vx, vy - GRAVITY * dt, vz];
    },
    bouncePoint(p) { return [p[0], 0, p[1]]; },
    bounceTime(p) { return p[2]; },
  };
}

export function fullTossModel(t0) {
  return {
    kind: 'fulltoss',
    nParams: 6,
    position(p, t) {
      const [x0, y0, z0, vx, vy, vz] = p;
      const dt = t - t0;
      return [x0 + vx * dt, y0 + vy * dt - 0.5 * GRAVITY * dt * dt, z0 + vz * dt];
    },
    velocity(p, t) {
      const [, , , vx, vy, vz] = p;
      return [vx, vy - GRAVITY * (t - t0), vz];
    },
    bouncePoint() { return null; },
    bounceTime() { return null; },
  };
}

/**
 * Time at which the trajectory (after tStart) reaches plane z = zPlane.
 * The ball travels towards decreasing z. Uses bisection on the model.
 */
export function timeAtZ(model, p, zPlane, tStart, tMax = tStart + 3) {
  const z = t => model.position(p, t)[2] - zPlane;
  let a = tStart, b = tStart + 0.01;
  if (z(a) <= 0) return tStart;
  while (z(b) > 0 && b < tMax) b = a + (b - a) * 2;
  if (z(b) > 0) return null;
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2;
    if (z(m) > 0) a = m; else b = m;
  }
  return (a + b) / 2;
}
