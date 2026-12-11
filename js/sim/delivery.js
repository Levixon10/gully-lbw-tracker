// Synthetic deliveries: build a true 3D ball path, then sample what a phone
// camera would see. Used by the unit tests and the in-app demo.
import { bounceModel, timeAtZ } from '../physics/trajectory.js';
import { project, apparentRadius, cameraCenter } from '../geometry/camera.js';
import { GRAVITY } from '../config.js';

/** Deterministic PRNG (mulberry32). */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussian(rand) {
  const u = Math.max(1e-12, rand()), v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Describe a delivery by where it is released, where it pitches, and the
 * lateral/vertical motion after pitching.
 */
export function makeDelivery({
  R = 0.0335,
  release = [0.3, 2.1, 19.0],
  bounce = [0.0, 5.0],          // (x, z) on the ground
  speed = 25,                    // m/s along the pitch before bounce
  afterBounceSpeedRatio = 0.88,
  bounceRestitution = 0.55,
  sideways = 0,                  // m/s lateral velocity after bounce (seam/spin)
  padZ = 1.2,                    // where the ball meets the pad (z)
} = {}) {
  const [rx, ry, rz] = release;
  const [bx, bz] = bounce;
  const T = (rz - bz) / speed;                 // flight time to bounce
  const ux = (bx - rx) / T;
  // y(T) = R: ry + uy0*T - g T^2/2 = R  -> velocity at bounce uy = uy0 - gT
  const uy0 = (R - ry + 0.5 * GRAVITY * T * T) / T;
  const uy = uy0 - GRAVITY * T;
  const vz = -speed * afterBounceSpeedRatio;
  const params = [bx, bz, T, ux, uy, -speed, ux * 0.9 + sideways, -uy * bounceRestitution, vz];
  const model = bounceModel(R);
  const tPad = timeAtZ(model, params, padZ, T);
  return { R, model, params, tRelease: 0, tBounce: T, tPad, padZ };
}

/** Position including the deflection after the pad. */
export function truePosition(d, t) {
  if (t <= d.tPad) return d.model.position(d.params, t);
  const p = d.model.position(d.params, d.tPad);
  const v = d.model.velocity(d.params, d.tPad);
  const dt = t - d.tPad;
  // Dead-bat style deflection: slow down a lot and pop sideways.
  return [p[0] + 1.5 * dt, p[1] + v[1] * 0.2 * dt, p[2] - v[2] * 0.15 * dt];
}

/**
 * Sample the camera's view of a delivery.
 * @returns {Array<{t,x,y,r,true:number[]}>}
 */
export function observe(d, P, { fps = 30, noisePx = 0.7, tEnd, seed = 7, timeOffset = 0 } = {}) {
  const rand = rng(seed);
  const C = cameraCenter(P);
  const end = tEnd ?? d.tPad + 0.25;
  const out = [];
  const t0 = timeOffset - Math.floor(timeOffset * fps) / fps; // sub-frame phase
  for (let t = t0; t <= end; t += 1 / fps) {
    if (t < d.tRelease) continue;
    const X = truePosition(d, t);
    const px = project(P, X);
    if (!px) continue;
    out.push({
      t,
      x: px[0] + gaussian(rand) * noisePx,
      y: px[1] + gaussian(rand) * noisePx,
      r: apparentRadius(P, X, d.R, C),
      true: X,
    });
  }
  return out;
}
