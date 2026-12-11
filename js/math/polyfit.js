// Polynomial least-squares fitting.
import { leastSquares } from './linalg.js';

/** Fit y = c0 + c1 x + ... + cd x^d. Returns coefficients or null. */
export function polyfit(xs, ys, degree) {
  const d = Math.min(degree, xs.length - 1);
  if (d < 0) return null;
  const A = xs.map(x => Array.from({ length: d + 1 }, (_, k) => x ** k));
  const c = leastSquares(A, ys);
  if (!c) return null;
  while (c.length < degree + 1) c.push(0);
  return c;
}

export const polyval = (c, x) => c.reduce((s, ck, k) => s + ck * x ** k, 0);

/** Sum of squared residuals of a polynomial fit. */
export function polyResidual(xs, ys, degree) {
  const c = polyfit(xs, ys, degree);
  if (!c) return { c: null, sse: 0 };
  const sse = xs.reduce((s, x, i) => s + (polyval(c, x) - ys[i]) ** 2, 0);
  return { c, sse };
}
