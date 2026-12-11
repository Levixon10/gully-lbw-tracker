// Link per-frame ball candidates into the single most plausible ball track.
//
// Dynamic programming over frames: each candidate keeps the best-scoring
// chain that ends at it. A link is allowed when the jump is not too large and
// the implied velocity does not change too abruptly (ballistic motion is
// smooth in the image between bounce/impact events). Gaps of a couple of
// frames are allowed (ball hidden by the bowler's body, missed detection).

/**
 * @param {Array<{t:number, cands:Array<{x,y,r,score}>}>} frames
 * @param {object} [o]
 * @returns {Array<{t,x,y,r,frame}>}
 */
export function linkTrack(frames, { maxJump = 80, maxGap = 3, accelTol = 25, minLength = 4 } = {}) {
  const nodes = []; // per frame: [{cand, best, prev, vel, len}]
  for (let f = 0; f < frames.length; f++) {
    nodes[f] = frames[f].cands.map(c => ({ c, f, best: c.score, prev: null, vel: null, len: 1 }));
    for (const node of nodes[f]) {
      for (let g = 1; g <= maxGap + 1 && f - g >= 0; g++) {
        for (const p of nodes[f - g]) {
          const dx = (node.c.x - p.c.x) / g, dy = (node.c.y - p.c.y) / g;
          const jump = Math.hypot(dx, dy);
          if (jump > maxJump || jump < 0.3) continue;
          let smooth = 1;
          if (p.vel) {
            const dv = Math.hypot(dx - p.vel[0], dy - p.vel[1]);
            if (dv > accelTol + 0.5 * Math.hypot(...p.vel)) continue;
            smooth = 1 / (1 + dv / 6);
          }
          const sizeOk = p.c.r && node.c.r ? Math.min(p.c.r, node.c.r) / Math.max(p.c.r, node.c.r) : 1;
          const s = p.best + node.c.score * (0.5 + 0.5 * smooth) * (0.6 + 0.4 * sizeOk) + 0.5 - 0.3 * (g - 1);
          if (s > node.best) {
            node.best = s; node.prev = p; node.vel = [dx, dy]; node.len = p.len + 1;
          }
        }
      }
    }
  }
  let end = null;
  for (const layer of nodes) for (const n of layer) if (n.len >= minLength && (!end || n.best > end.best)) end = n;
  const track = [];
  for (let n = end; n; n = n.prev) track.push({ t: frames[n.f].t, x: n.c.x, y: n.c.y, r: n.c.r, frame: n.f });
  return track.reverse();
}
