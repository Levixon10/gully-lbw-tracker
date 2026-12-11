// End-to-end analysis of a tracked delivery: segment, fit, decide, score.
import { findBounce, medianStep, cleanTrack } from '../physics/segment.js';
import { fitWithTrim, fitTrajectory, scanImpact3d } from '../physics/fit3d.js';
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
  const sorted = track.slice().sort((a, b) => a.t - b.t);
  // Hand-marked points are trusted; only automatic detections get cleaned.
  const hasManual = sorted.some(p => p.manual);
  const { pts, removed } = hasManual ? { pts: sorted, removed: [] } : cleanTrack(sorted);
  if (pts.length < MIN_TRACK_POINTS) {
    return { ok: false, error: `Only ${pts.length} ball positions found — need at least ${MIN_TRACK_POINTS}. Try marking the ball manually.` };
  }
  const step = medianStep(pts);

  // Impact first (the bounce search must not see post-impact points). Only
  // frames where the ball is within a few metres of the batter can be the impact.
  // From behind the bowler everything on the pitch line overlaps in the image,
  // so judge "near" by depth from a rough first fit of the whole track.
  const rough = fitTrajectory({ P, pts, bounceIndex: findBounce(pts).index, R, pitchLength: settings.pitchLength, maxIter: 60 });
  const nearZ = (settings.maxImpactDistance ?? 5) + 1.5;
  const isNear = p => rough.model.position(rough.params, p.t)[2] < nearZ;
  let impactIndex = overrides.impactIndex;
  if (impactIndex === undefined) {
    impactIndex = scanImpact3d({
      P, pts, R, pitchLength: settings.pitchLength, isNear,
      bounceOf: head => ('bounceIndex' in overrides ? overrides.bounceIndex : findBounce(head).index),
    });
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
    removed,
  };
}
