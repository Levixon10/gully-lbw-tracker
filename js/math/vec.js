// Tiny 2D/3D vector helpers on plain arrays.

export const add = (a, b) => a.map((v, i) => v + b[i]);
export const sub = (a, b) => a.map((v, i) => v - b[i]);
export const scale = (a, s) => a.map(v => v * s);
export const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
export const norm = a => Math.sqrt(dot(a, a));
export const dist = (a, b) => norm(sub(a, b));
export const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function normalize(a) {
  const n = norm(a);
  return n === 0 ? a.slice() : scale(a, 1 / n);
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
