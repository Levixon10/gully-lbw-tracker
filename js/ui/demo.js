// Demo mode: render a synthetic delivery and run it through the real pipeline,
// so the app can be tried without a match (or to sanity-check a phone).
import { $, go, toast } from './dom.js';
import { lookAtCamera } from '../sim/synthCamera.js';
import { makeDelivery } from '../sim/delivery.js';
import { renderDelivery } from '../sim/render.js';
import { state } from '../state.js';

export const SCENARIOS = [
  { name: 'Plumb in front', d: { release: [0.25, 2.1, 19], bounce: [0.02, 5.2], padZ: 1.4 } },
  { name: 'Missing leg', d: { release: [0.5, 2.1, 19], bounce: [0.05, 5.5], sideways: 1.8, padZ: 1.6 } },
  { name: 'Pitched outside leg', d: { release: [0.6, 2.1, 19], bounce: [0.42, 5.0], sideways: -1.8, padZ: 1.4 } },
  { name: 'Going over the top', d: { release: [0.2, 2.1, 19], bounce: [0, 8.8], bounceRestitution: 0.95, padZ: 2.6 } },
  { name: "Clipping off stump (umpire's call)", d: { release: [0.1, 2.1, 19], bounce: [-0.05, 4.6], sideways: -0.12, padZ: 1.2 } },
  { name: 'Hit outside off, playing a shot', d: { release: [0.1, 2.1, 19], bounce: [-0.05, 4.6], sideways: -0.45, padZ: 1.2 } },
  { name: 'Yorker on the toe', d: { release: [0.2, 2.2, 19], bounce: [0.0, 1.6], speed: 26, padZ: 0.9 } },
];

let n = 0;

export function runDemo(which) {
  const s = state.settings;
  const sc = SCENARIOS[which ?? (n++ % SCENARIOS.length)];
  const W = 960, H = 540;
  const L = s.pitchLength;
  // scale the scenario to the configured pitch length
  const k = L / 20.12;
  const d = makeDelivery({
    ...sc.d,
    release: [sc.d.release[0], sc.d.release[1], sc.d.release[2] * k],
    bounce: [sc.d.bounce[0], sc.d.bounce[1] * k],
    padZ: sc.d.padZ,
    R: 0.0335,
  });
  const P = lookAtCamera({ eye: [0.1, 1.7, L + 1.2], target: [0, 0.3, 0], width: W, height: H, fovDeg: 40 });
  const raw = renderDelivery(d, P, { width: W, height: H, fps: 60, settings: s, seed: (Math.random() * 1e9) | 0 });
  const frames = raw.map(f => ({ t: f.t, image: new ImageData(f.image.data, W, H) }));
  toast(`Demo: ${sc.name}`, 2500);
  go('processing', { frames, crop: { x: 0, y: 0, w: 1, h: 1 }, size: { w: W, h: H }, P, demo: true, calThumb: null });
}

export function initDemo() {
  $('#go-demo').addEventListener('click', () => runDemo());
}
