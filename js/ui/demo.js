// Demo mode: render a synthetic delivery and run it through the real pipeline,
// so the app can be tried without a match (or to sanity-check a phone).
import { $, go, toast } from './dom.js';
import { lookAtCamera } from '../sim/synthCamera.js';
import { makeDelivery } from '../sim/delivery.js';
import { renderDelivery } from '../sim/render.js';
import { state } from '../state.js';
import { SCENARIOS } from './demo-scenarios.js';

export { SCENARIOS };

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
