// Confidence of an LBW call.
//
// 1. Monte Carlo: draw many plausible trajectories from the fit's parameter
//    covariance (plus jitter on the impact time) and re-run the decision for
//    each. The share that agrees with the main verdict is the raw confidence.
// 2. Track quality: few tracked points, a poor fit or a long prediction
//    after impact all pull the confidence back towards 50/50.
import { cholesky } from '../math/linalg.js';
import { rng, gaussian } from '../sim/delivery.js';
import { lbwGeometry } from './geometry.js';
import { decide } from './rules.js';
import { clamp } from '../math/vec.js';

export function sampleParams(mean, cov, count, rand, inflate = 1) {
  if (!cov) return Array.from({ length: count }, () => mean.slice());
  const L = cholesky(cov.map(r => r.map(v => v * inflate)));
  return Array.from({ length: count }, () => {
    const z = mean.map(() => gaussian(rand));
    return mean.map((m, i) => m + L[i].reduce((s, l, k) => s + l * z[k], 0));
  });
}

/** 0..1 score for how much we trust the tracking itself. */
export function trackQuality({ usedPoints, rmsPx, predictionDistance, isBounce, preBounce = 3 }) {
  const pts = clamp((usedPoints - 4) / 8, 0, 1);              // 12+ points: full marks
  const fit = clamp(1 - (rmsPx - 1.5) / 5, 0, 1);              // < 1.5 px rms: full marks
  const dist = predictionDistance <= 2.5 ? 1 : clamp(1 - (predictionDistance - 2.5) / 5, 0.4, 1);
  const shape = isBounce ? (preBounce >= 3 ? 1 : 0.85) : 0.8;  // full tosses are harder from behind
  return clamp(0.15 + 0.85 * pts * fit * dist * shape, 0, 1);
}

/**
 * @returns {{verdict, decision, geometry, rawConfidence, quality, confidence, pOut, tallies}}
 */
export function assessLbw({ fit, tImpact, frameStep, R, settings, shotOffered = true, samples = 400, seed = 42 }) {
  const geometry = lbwGeometry(fit, tImpact, R);
  const decision = decide(geometry, settings, R, shotOffered);
  const rand = rng(seed);
  // The covariance from the fit is already scaled by the residual variance.
  const draws = sampleParams(fit.params, fit.covariance, samples, rand);
  const tallies = { OUT: 0, 'NOT OUT': 0, pitching: {}, impact: {}, wickets: {} };
  const cloud = [];
  for (const p of draws) {
    const t = tImpact + (rand() - 0.5) * frameStep;
    const g = lbwGeometry({ ...fit, params: p }, t, R);
    const d = decide(g, settings, R, shotOffered);
    tallies[d.verdict]++;
    if (g.atStumps && cloud.length < 200) cloud.push(g.atStumps);
    for (const k of ['pitching', 'impact', 'wickets']) tallies[k][d[k]] = (tallies[k][d[k]] || 0) + 1;
  }
  const pOut = tallies.OUT / samples;
  const rawConfidence = decision.verdict === 'OUT' ? pOut : 1 - pOut;
  const quality = trackQuality({
    usedPoints: fit.used ?? fit.pixelErrors.length,
    rmsPx: fit.rmsPx ?? 1,
    predictionDistance: geometry.predictionDistance,
    isBounce: fit.isBounce,
    preBounce: fit.preBounce ?? 3,
  });
  const confidence = 0.5 + (rawConfidence - 0.5) * quality;
  return { verdict: decision.verdict, decision, geometry, rawConfidence, quality, confidence, pOut, tallies, cloud };
}
