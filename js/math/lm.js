// Levenberg–Marquardt non-linear least squares with a numeric Jacobian.
import { solve, inverse } from './linalg.js';

function jacobian(fn, p, r0, steps) {
  const J = r0.map(() => new Array(p.length).fill(0));
  for (let j = 0; j < p.length; j++) {
    const h = steps?.[j] ?? Math.max(1e-6, Math.abs(p[j]) * 1e-6);
    const q = p.slice(); q[j] += h;
    const r1 = fn(q);
    for (let i = 0; i < r0.length; i++) J[i][j] = (r1[i] - r0[i]) / h;
  }
  return J;
}

const sumSq = r => r.reduce((s, v) => s + v * v, 0);

/**
 * Minimise sum(residuals(p)^2).
 * @param {(p:number[])=>number[]} residuals
 * @param {number[]} p0 initial parameters
 * @returns {{params:number[], cost:number, rms:number, covariance:number[][]|null, iterations:number}}
 */
export function levenbergMarquardt(residuals, p0, { maxIter = 100, tol = 1e-10, steps } = {}) {
  let p = p0.slice();
  let r = residuals(p);
  let cost = sumSq(r);
  let lambda = 1e-3;
  let it = 0;
  for (; it < maxIter; it++) {
    const J = jacobian(residuals, p, r, steps);
    const n = p.length;
    const JtJ = Array.from({ length: n }, (_, a) =>
      Array.from({ length: n }, (_, b) => J.reduce((s, row) => s + row[a] * row[b], 0)));
    const Jtr = Array.from({ length: n }, (_, a) => J.reduce((s, row, i) => s + row[a] * r[i], 0));
    let improved = false;
    for (let tries = 0; tries < 12; tries++) {
      const A = JtJ.map((row, i) => row.map((v, j) => (i === j ? v + lambda * (v || 1) : v)));
      const delta = solve(A, Jtr.map(v => -v));
      if (!delta) { lambda *= 10; continue; }
      const q = p.map((v, i) => v + delta[i]);
      const rq = residuals(q);
      const cq = sumSq(rq);
      if (Number.isFinite(cq) && cq < cost) {
        const rel = (cost - cq) / (cost || 1);
        p = q; r = rq; cost = cq; lambda = Math.max(lambda / 3, 1e-12);
        improved = true;
        if (rel < tol) it = maxIter;
        break;
      }
      lambda *= 8;
    }
    if (!improved) break;
  }
  const J = jacobian(residuals, p, r, steps);
  const n = p.length, m = r.length;
  const JtJ = Array.from({ length: n }, (_, a) =>
    Array.from({ length: n }, (_, b) => J.reduce((s, row) => s + row[a] * row[b], 0)));
  const dof = Math.max(1, m - n);
  const sigma2 = cost / dof;
  const inv = inverse(JtJ);
  const covariance = inv ? inv.map(row => row.map(v => v * sigma2)) : null;
  return { params: p, cost, rms: Math.sqrt(cost / Math.max(1, m)), covariance, iterations: it };
}
