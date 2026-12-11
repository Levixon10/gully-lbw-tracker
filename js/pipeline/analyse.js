// End-to-end analysis of a tracked delivery: segment, fit, decide, score.
import { findBounce, findImpact, medianStep } from '../physics/segment.js';
import { fitWithTrim, scanImpact3d } from '../physics/fit3d.js';
import { assessLbw } from '../lbw/confidence.js';
import { BALLS, MIN_TRACK_POINTS } from '../config.js';

/**
 * @param {object} o
 * @param {number[][]} o.P              camera projection matrix
 * @param {Array<{t,x,y,r}>} o.track    ball track (seconds, pixels)
 * @param {object} o.settings
 * @param {boolean} [o.shotOffered]
 * @param {{bounceIndex?:number|null, impactIndex?:number}} [o.overrides]
 */
export function analyseDelivery({ P, track, settings, shotOffered = true, overrides = {} }) {
  const R = BALLS[settings.ball]?.radius ?? 0.035;
  const pts = track.slice().sort((a, b) => a.t - b.t);
  if (pts.length < MIN_TRACK_POINTS) {
    return { ok: false, error: `Only ${pts.length} ball positions found — need at least ${MIN_TRACK_POINTS}. Try marking the ball manually.` };
  }
  const step = medianStep(pts);

  // Impact first on the raw track (bounce search must not see post-impact points).
  let bounceGuess = 'bounceIndex' in overrides ? overrides.bounceIndex : findBounce(pts).index;
  let impactIndex = overrides.impactIndex;
  if (impactIndex === undefined) {
    // 2D change point gives an upper bound; the 3D scan finds the earliest
    // frame that breaks away from a physical flight path.
    const coarse = findImpact(pts, bounceGuess ?? 0);
    impactIndex = scanImpact3d({ P, pts, bounceIndex: bounceGuess, R, pitchLength: settings.pitchLength, upTo: Math.min(pts.length, coarse + 1) });
  }
  const pre = pts.slice(0, impactIndex);
  const bounceIndex = 'bounceIndex' in overrides ? overrides.bounceIndex : findBounce(pre).index;

  if (pre.length < MIN_TRACK_POINTS) {
    return { ok: false, error: 'Too few ball positions before the impact.' };
  }

  const fit = fitWithTrim({ P, pts: pre, bounceIndex, R, pitchLength: settings.pitchLength });
  fit.preBounce = fit.bounceIndex ?? 0;
  const lastUsed = fit.usedPoints[fit.usedPoints.length - 1];
  const lastIdx = pts.indexOf(lastUsed);
  const next = pts[lastIdx + 1];
  const tImpact = next ? (lastUsed.t + next.t) / 2 : lastUsed.t + step / 2;

  const impactPos = fit.model.position(fit.params, tImpact);
  if (impactPos[2] > (settings.maxImpactDistance ?? 5)) {
    return {
      ok: false, fit, track: pts,
      error: `The ball was lost ${impactPos[2].toFixed(1)} m from the stumps — too early to judge. ` +
        'Hold the phone steadier or mark the ball by hand in Review.',
    };
  }

  const assessment = assessLbw({
    fit, tImpact, frameStep: step, R, settings, shotOffered,
    samples: settings.monteCarloSamples ?? 400,
  });
  return {
    ok: true,
    ...assessment,
    fit,
    R,
    tImpact,
    bounceIndex,
    impactIndex: lastIdx + 1,
    track: pts,
  };
}
