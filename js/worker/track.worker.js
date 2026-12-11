// Web worker: heavy per-pixel ball tracking off the main thread.
// Input frames come in as transferable buffers and go back the same way so
// the result screen can replay them.
import { trackBall } from '../vision/trackBall.js';
import { corridorPolygon, makeRoiTest } from '../vision/roi.js';
import { estimateShift } from '../capture/stabilize.js';
import { apparentRadius } from '../geometry/camera.js';
import { BALL_COLOURS, BALLS } from '../config.js';

self.onmessage = e => {
  const { id, frames, P, settings, calThumb, crop } = e.data;
  try {
    const R = BALLS[settings.ball]?.radius ?? 0.035;
    const w = frames[0].width, h = frames[0].height;

    // 1. Hand-shake: shift of each frame against the calibration thumbnail.
    let shifts = frames.map(() => [0, 0]);
    if (calThumb && frames[0].thumb && calThumb.w === frames[0].thumbW) {
      const step = 4;
      const sample = [];
      for (let i = 0; i < frames.length; i += step) {
        const f = frames[i];
        const s = estimateShift(calThumb.data, f.thumb, f.thumbW, f.thumbH, 10);
        // thumbnail px -> processing px
        sample.push([i, [(s.dx / f.thumbW) / crop.w * w, (s.dy / f.thumbH) / crop.h * h]]);
      }
      shifts = frames.map((_, i) => {
        const k = Math.min(sample.length - 1, Math.floor(i / step));
        const [i0, s0] = sample[k];
        const [i1, s1] = sample[Math.min(sample.length - 1, k + 1)];
        const f = i1 === i0 ? 0 : (i - i0) / (i1 - i0);
        return [s0[0] + (s1[0] - s0[0]) * f, s0[1] + (s1[1] - s0[1]) * f];
      });
      post({ id, type: 'progress', step: 'Steadying the picture', value: 0.1 });
    }
    const med = shifts.map(s => s[0]).sort((a, b) => a - b)[shifts.length >> 1] || 0;
    const medY = shifts.map(s => s[1]).sort((a, b) => a - b)[shifts.length >> 1] || 0;

    // 2. Where can the ball be, and how big?
    const poly = corridorPolygon(P, { zMax: settings.pitchLength + 1, halfWidth: 1.8 })
      .map(([x, y]) => [x + med, y + medY]);
    const inRoi = makeRoiTest(poly);
    const far = apparentRadius(P, [0, 0.5, 0], R);
    const near = apparentRadius(P, [0, 2, settings.pitchLength - 1], R);
    const opts = {
      inRoi,
      colour: BALL_COLOURS[settings.ballColour],
      minR: Math.max(0.6, far * 0.4),
      maxR: Math.max(6, near * 2.5),
      threshold: settings.diffThreshold ?? 18,
      link: { maxJump: Math.max(40, near * 12) },
    };

    // 3. Detect and link.
    const imgs = frames.map(f => ({ t: f.t, image: { data: new Uint8ClampedArray(f.data), width: f.width, height: f.height } }));
    const { track, candidates } = trackBall(imgs, opts, (i, n) => {
      if (i % 10 === 0) post({ id, type: 'progress', step: 'Finding the ball', value: 0.1 + 0.85 * i / n });
    });

    // 4. Undo hand-shake so the track is in calibration coordinates.
    const steadyTrack = track.map(p => ({
      ...p,
      rawX: p.x, rawY: p.y,
      x: p.x - shifts[p.frame][0],
      y: p.y - shifts[p.frame][1],
    }));
    post({
      id, type: 'done', track: steadyTrack, shifts,
      candidateCounts: candidates.map(c => c.cands.length),
      roi: poly,
      buffers: frames.map(f => f.data),
    }, frames.map(f => f.data));
  } catch (err) {
    // hand the frames back even on failure so they can still be reviewed
    post({ id, type: 'error', message: err.message || String(err), buffers: frames.map(f => f.data) }, frames.map(f => f.data));
  }
};

function post(msg, transfer = []) { self.postMessage(msg, transfer); }
