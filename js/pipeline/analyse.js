// End-to-end analysis of a tracked delivery: segment, fit, decide, score.
import { findBounce, medianStep, cleanTrack } from '../physics/segment.js';
import { fitWithTrim, fitTrajectory, scanImpact3d } from '../physics/fit3d.js';
import { assessLbw } from '../lbw/confidence.js';
import { BALLS, MIN_TRACK_POINTS, MAX_REPROJECTION_PX } from '../config.js';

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
  // The impact was missed and the track ran on past the pad (deflection):
  // cut it where the path reaches the stumps and try once more.
  if (impactPos[2] < -0.3 && overrides.impactIndex === undefined && !overrides.retried) {
    const cut = pts.findIndex(p => fit.model.position(fit.params, p.t)[2] < 0.15);
    if (cut > MIN_TRACK_POINTS) {
      const again = analyseDelivery({ P, track: pts, settings, shotOffered, overrides: { ...overrides, impactIndex: cut, retried: true } });
      if (again.ok) return { ...again, removed };
    }
  }
  const doubt = implausible(fit, pts[0].t, tImpact, settings);
  if (doubt) {
    return { ok: false, fit, track: pts, error: `That doesn't look like a delivery: ${doubt}. Mark the ball by hand in Review if it was.` };
  }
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

/** Reasons a fitted "track" is not a bowled ball (null when it looks fine). */
export function implausible(fit, tFirst, tImpact, settings) {
  const a = fit.model.position(fit.params, tFirst);
  const b = fit.model.position(fit.params, tImpact);
  const speed = -fit.model.velocity(fit.params, tImpact)[2];
  if (!fit.params.every(Number.isFinite) || !b.every(Number.isFinite)) return 'the flight path could not be fitted';
  if (fit.rmsPx > MAX_REPROJECTION_PX) return `the path fits the video poorly (${fit.rmsPx.toFixed(1)} px)`;
  if (!(speed > 5 && speed < 50)) return `pace of ${(speed * 3.6).toFixed(0)} km/h towards the batter`;
  if (a[2] - b[2] < Math.min(4, settings.pitchLength * 0.3)) return `it only travelled ${(a[2] - b[2]).toFixed(1)} m down the pitch`;
  // where it meets the batter: on the pitch, in front of the stumps, above ground
  if (Math.abs(b[0]) > 2.5) return `it reached the batter ${Math.abs(b[0]).toFixed(1)} m to the side of the stumps`;
  if (b[2] < -1) return `it was already ${(-b[2]).toFixed(1)} m past the stumps`;
  if (b[1] < -0.2 || b[1] > 3) return `it reached the batter ${b[1].toFixed(1)} m above the ground`;
  return null;
}
