// Accuracy benchmark: render every demo scenario with several noise seeds,
// run the full pipeline (tracking + judging) and compare with ground truth.
//   node tools/benchmark.mjs [seeds]
//   PITCH=16 STUMPS=30x60 node tools/benchmark.mjs   (any pitch length in m, stumps in cm)
import { makeDelivery } from '../js/sim/delivery.js';
import { renderDelivery } from '../js/sim/render.js';
import { trackBall } from '../js/vision/trackBall.js';
import { corridorPolygon, makeRoiTest } from '../js/vision/roi.js';
import { DEFAULT_SETTINGS, BALL_COLOURS } from '../js/config.js';
import { lookAtCamera } from '../js/sim/synthCamera.js';
import { apparentRadius } from '../js/geometry/camera.js';
import { analyseDelivery } from '../js/pipeline/analyse.js';
import { lbwGeometry } from '../js/lbw/geometry.js';
import { decide } from '../js/lbw/rules.js';

const s = { ...DEFAULT_SETTINGS };
if (process.env.PITCH) s.pitchLength = +process.env.PITCH;
if (process.env.STUMPS) { const [w, h] = process.env.STUMPS.split('x').map(Number); s.stumpWidth = w / 100; s.stumpHeight = h / 100; }
// scenarios are written for 22 yards; scale them like the demo does
const k = s.pitchLength / 20.12;
const SCENARIOS = (await import('../js/ui/demo-scenarios.js')).SCENARIOS.map(sc => ({ ...sc, d: { ...sc.d,
  release: [sc.d.release[0], sc.d.release[1], sc.d.release[2] * k], bounce: [sc.d.bounce[0], sc.d.bounce[1] * k] } }));
console.log(`pitch ${s.pitchLength} m, stumps ${s.stumpWidth * 100} × ${s.stumpHeight * 100} cm`);
const seeds = +(process.argv[2] || 4);
const first = +(process.argv[3] || 1);
const W = 960, H = 540, R = 0.0335;
const P = lookAtCamera({ eye: [0.1, 1.7, s.pitchLength + 1.2], target: [0, 0.3, 0], width: W, height: H, fovDeg: 40 });
const far = apparentRadius(P, [0, 0.5, 0], R), near = apparentRadius(P, [0, 2, s.pitchLength - 1], R);
const inRoi = makeRoiTest(corridorPolygon(P, { zMax: s.pitchLength + 1, halfWidth: 1.8 }));
const opts = { inRoi, colour: BALL_COLOURS[s.ballColour], minR: Math.max(0.6, far * 0.4), maxR: Math.max(6, near * 2.5), threshold: 18, link: { maxJump: Math.max(40, near * 12) } };

let right = 0, total = 0, errSum = 0, errN = 0;
for (const sc of SCENARIOS) {
  const d = makeDelivery({ ...sc.d, R });
  const truth = decide(lbwGeometry({ model: d.model, params: d.params }, d.tPad, R), s, R);
  const tg = lbwGeometry({ model: d.model, params: d.params }, d.tPad, R);
  const row = [];
  let se = 0, sn = 0;
  for (let seed = first; seed < first + seeds; seed++) {
    const frames = renderDelivery(d, P, { width: W, height: H, fps: 60, settings: s, seed: seed * 7919 });
    const { track } = trackBall(frames, opts);
    const r = analyseDelivery({ P, track, settings: { ...s, monteCarloSamples: 150 } });
    total++;
    if (!r.ok) { row.push('—'); continue; }
    const ok = r.verdict === truth.verdict;
    if (ok) right++;
    if (r.geometry.atStumps && tg.atStumps) {
      const e = Math.hypot(r.geometry.atStumps[0] - tg.atStumps[0], r.geometry.atStumps[1] - tg.atStumps[1]);
      errSum += e; errN++; se += e; sn++;
    }
    row.push(`${ok ? '✓' : '✗'}${Math.round(r.confidence * 100)}`);
  }
  console.log(`${sc.name.padEnd(36)} truth ${truth.verdict.padEnd(7)} ${row.join(' ').padEnd(26)} err ${sn ? (100 * se / sn).toFixed(1) : '–'} cm`);
}
console.log(`\nCorrect ${right}/${total} (${Math.round(100 * right / total)}%), mean stump-point error ${(100 * errSum / Math.max(1, errN)).toFixed(1)} cm`);
