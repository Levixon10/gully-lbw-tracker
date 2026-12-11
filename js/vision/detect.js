// Ball candidate detection in one frame using three-frame differencing:
// a pixel is "moving here, now" if it differs from BOTH the previous and the
// next frame. Static background and slow bodies drop out; the fast ball stays.
import { findBlobs } from './blobs.js';
import { colourScore } from './pixels.js';

/**
 * @param {Uint8Array} gPrev grey previous frame
 * @param {Uint8Array} gCur  grey current frame
 * @param {Uint8Array} gNext grey next frame
 * @param {{data,width,height}} rgba current frame (for colour)
 * @param {object} opts
 * @param {(x:number,y:number)=>boolean} [opts.inRoi] region of interest test
 * @param {object} [opts.colour] ball colour preset
 * @param {number} [opts.threshold] grey-level difference threshold
 * @param {number} [opts.minR] [opts.maxR] expected radius range in px
 */
export function detectCandidates(gPrev, gCur, gNext, rgba, opts = {}) {
  const { width, height, data } = rgba;
  const { inRoi = null, colour = null, threshold = 18, minR = 0.8, maxR = 25 } = opts;
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) {
    const c = gCur[i];
    if (Math.abs(c - gPrev[i]) > threshold && Math.abs(c - gNext[i]) > threshold) mask[i] = 1;
  }
  const blobs = findBlobs(mask, width, height, {
    minArea: Math.max(1, Math.floor(Math.PI * minR * minR * 0.5)),
    maxArea: Math.ceil(Math.PI * maxR * maxR * 3),
  });
  const out = [];
  for (const b of blobs) {
    if (inRoi && !inRoi(b.cx, b.cy)) continue;
    if (b.aspect > 5) continue;                       // long thin things: arms, bats, legs
    let r = 0, g = 0, bl = 0;
    for (const p of b.pixels) { r += data[p * 4]; g += data[p * 4 + 1]; bl += data[p * 4 + 2]; }
    const n = b.pixels.length || 1;
    const col = colourScore(colour, r / n, g / n, bl / n);
    const bw = b.maxX - b.minX + 1, bh = b.maxY - b.minY + 1;
    // motion blur stretches one axis; partial (crescent) masks shrink the area
    const radius = Math.max(Math.min(bw, bh) / 2, Math.min(Math.sqrt(b.area / Math.PI), Math.max(bw, bh) / 2));
    const shape = Math.min(1, b.fill / 0.6) * (b.aspect <= 2 ? 1 : 2 / b.aspect);
    const score = col * shape;
    if (score < 0.05) continue;
    out.push({ x: b.cx, y: b.cy, r: radius, area: b.area, score, colour: [r / n, g / n, bl / n] });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 12);
}
