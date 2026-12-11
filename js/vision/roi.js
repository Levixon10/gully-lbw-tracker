// Region of interest: the corridor of air above the pitch where the ball can
// be, projected into the image as a convex polygon.
import { project } from '../geometry/camera.js';

function convexHull(points) {
  const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  for (const p of pts.slice().reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

export function pointInPolygon([x, y], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Image polygon covering |x| <= halfWidth, 0 <= y <= height, zMin <= z <= zMax.
 * Corners behind the camera are clipped by pulling zMax in.
 */
export function corridorPolygon(P, { halfWidth = 1.6, height = 2.8, zMin = -1.2, zMax }) {
  const corners = [];
  for (const x of [-halfWidth, halfWidth]) for (const y of [0, height]) for (const z of [zMin, zMax]) {
    let p = project(P, [x, y, z]);
    let zz = z;
    while (!p && zz > zMin) { zz -= 0.5; p = project(P, [x, y, zz]); }
    if (p) corners.push(p);
  }
  return convexHull(corners);
}

/** Build a fast inRoi(x, y) test, in processing-image pixels. */
export function makeRoiTest(poly, scale = 1) {
  const scaled = poly.map(([x, y]) => [x * scale, y * scale]);
  return (x, y) => pointInPolygon([x, y], scaled);
}
