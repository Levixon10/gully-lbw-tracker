// Hand-shake compensation: estimate how far the whole picture has slid
// between two small greyscale thumbnails (sum of absolute differences search).
// Moving players cover only a small part of the frame, so the background
// dominates the match.

/**
 * @param {Uint8Array} ref reference thumbnail (e.g. the calibration frame)
 * @param {Uint8Array} cur current thumbnail
 * @param {number} w width
 * @param {number} h height
 * @param {number} maxShift search radius in thumbnail pixels
 * @returns {{dx:number, dy:number, score:number}} shift of `cur` relative to `ref`
 */
export function estimateShift(ref, cur, w, h, maxShift = 8) {
  const margin = maxShift + 1;
  const sad = (dx, dy) => {
    let s = 0, n = 0;
    for (let y = margin; y < h - margin; y += 2) {
      const ry = y * w, cy = (y + dy) * w;
      for (let x = margin; x < w - margin; x += 2) {
        s += Math.abs(ref[ry + x] - cur[cy + x + dx]);
        n++;
      }
    }
    return s / n;
  };
  let best = { dx: 0, dy: 0, score: sad(0, 0) };
  for (let dy = -maxShift; dy <= maxShift; dy++) {
    for (let dx = -maxShift; dx <= maxShift; dx++) {
      const s = sad(dx, dy);
      if (s < best.score) best = { dx, dy, score: s };
    }
  }
  // Sub-pixel refinement. SAD is V-shaped around the optimum, so fit a "V"
  // (equal-angle lines) through the minimum and its two neighbours.
  const refine = (m, c, p) => {
    const den = 2 * (Math.max(m, p) - c);
    return den > 1e-9 ? (m - p) / den : 0;
  };
  const { dx, dy } = best;
  if (Math.abs(dx) < maxShift && Math.abs(dy) < maxShift) {
    best.dx = dx + refine(sad(dx - 1, dy), best.score, sad(dx + 1, dy));
    best.dy = dy + refine(sad(dx, dy - 1), best.score, sad(dx, dy + 1));
  }
  return best;
}

/** Shake level 0..1 from the shift between consecutive thumbnails. */
export function steadiness(shiftPx, thumbW) {
  const frac = Math.hypot(shiftPx.dx, shiftPx.dy) / thumbW;
  return Math.max(0, 1 - frac / 0.01);
}
