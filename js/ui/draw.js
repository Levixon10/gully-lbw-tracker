// Visualisations for the result screen: replay overlay, stumps view, pitch map.
import { project } from '../geometry/camera.js';
import { offSign } from '../lbw/rules.js';

const COL = {
  track: '#38bdf8', fit: '#fbbf24', predicted: '#ef4444', bounce: '#f97316', impact: '#a855f7',
  stumps: '#f1f5f9', zone: 'rgba(239,68,68,.18)', uc: 'rgba(245,158,11,.35)', grid: '#334155',
};

let scratch = null;
/** Draw an ImageData scaled into a canvas area. */
export function drawImageData(ctx, img, w, h) {
  if (!scratch || scratch.width !== img.width || scratch.height !== img.height) {
    scratch = new OffscreenCanvas(img.width, img.height);
  }
  scratch.getContext('2d').putImageData(img, 0, 0);
  ctx.drawImage(scratch, 0, 0, w, h);
}

function polyline(ctx, pts, { color, width = 2, dash = [] }) {
  if (pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.restore();
}

function dot(ctx, [x, y], r, color, stroke = '#000') {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = stroke; ctx.stroke();
}

/**
 * Replay frame with ball-tracking overlay.
 * @param {object} o
 * @param {number} o.scale  canvas px per processing px
 * @param {number} o.t      current replay time
 */
export function drawReplay(ctx, { image, w, h, scale, P, result, t, shift = [0, 0], settings }) {
  ctx.clearRect(0, 0, w, h);
  if (image) drawImageData(ctx, image, w, h);
  if (!result?.ok || !P) return;
  // Overlay points are in steadied (calibration) coordinates; add the frame's shake back.
  const S = ([x, y]) => [(x + shift[0]) * scale, (y + shift[1]) * scale];
  const proj = X => { const p = project(P, X); return p ? S(p) : null; };

  // stumps outline at the batter's end
  const hw = settings.stumpWidth / 2;
  const corners = [[-hw, 0, 0], [-hw, settings.stumpHeight, 0], [hw, settings.stumpHeight, 0], [hw, 0, 0]].map(proj);
  if (corners.every(Boolean)) polyline(ctx, [...corners, corners[0]], { color: COL.stumps, width: 1 });

  // tracked detections up to now
  for (const p of result.track) {
    if (p.t > t) break;
    dot(ctx, S([p.x, p.y]), 2.5, COL.track, 'transparent');
  }
  // fitted path up to now (drawn as a smooth curve), then the prediction
  const { model, params } = result.fit;
  const t0 = result.track[0].t;
  const fitted = [];
  for (let tt = t0; tt <= Math.min(t, result.tImpact); tt += 1 / 240) {
    const q = proj(model.position(params, tt));
    if (q) fitted.push(q);
  }
  polyline(ctx, fitted, { color: COL.fit, width: 3 });
  if (t >= result.tImpact) {
    const pred = result.geometry.predictedPath.map(proj).filter(Boolean);
    polyline(ctx, pred, { color: COL.predicted, width: 3, dash: [6, 5] });
    const imp = proj(result.geometry.impact);
    if (imp) dot(ctx, imp, 6, COL.impact);
  }
  const b = result.geometry.bounce;
  if (b && t >= model.bounceTime(params)) {
    const q = proj([b[0], 0, b[2]]);
    if (q) dot(ctx, q, 6, COL.bounce);
  }
}

/**
 * Front-on view of the stumps (as seen from the bowler's end) with where the
 * ball would have arrived, plus the Monte Carlo spread.
 */
export function drawStumpsView(ctx, w, h, { settings, R, atStumps, cloud = [], decision }) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, w, h);
  const span = 0.9;                                   // metres shown left-right
  const sc = w / span;
  const ground = h - 24;
  const X = x => w / 2 + x * sc, Y = y => ground - y * sc;
  const hw = settings.stumpWidth / 2, sh = settings.stumpHeight;

  ctx.strokeStyle = COL.grid; ctx.beginPath(); ctx.moveTo(0, ground); ctx.lineTo(w, ground); ctx.stroke();
  // umpire's call band and wicket zone
  ctx.fillStyle = COL.uc; ctx.fillRect(X(-hw - R), Y(sh + R), 2 * (hw + R) * sc, (sh + R) * sc);
  ctx.fillStyle = COL.zone; ctx.fillRect(X(-hw), Y(sh), 2 * hw * sc, sh * sc);
  // three stumps and bails
  const sw = 0.035 * sc;
  for (const sx of [-hw + 0.0175, 0, hw - 0.0175]) {
    ctx.fillStyle = COL.stumps; ctx.fillRect(X(sx) - sw / 2, Y(sh - 0.013), sw, (sh - 0.013) * sc);
  }
  ctx.fillStyle = '#fbbf24'; ctx.fillRect(X(-hw), Y(sh), 2 * hw * sc, 0.013 * sc);

  // off/leg labels
  const off = offSign(settings);
  ctx.fillStyle = '#93a1bd'; ctx.font = '12px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(off < 0 ? 'OFF' : 'LEG', 22, 18);
  ctx.fillText(off < 0 ? 'LEG' : 'OFF', w - 22, 18);

  for (const [x, y] of cloud) {
    ctx.fillStyle = 'rgba(56,189,248,.18)';
    ctx.beginPath(); ctx.arc(X(x), Y(y), 2, 0, Math.PI * 2); ctx.fill();
  }
  if (atStumps) {
    const [x, y] = atStumps;
    const col = decision?.wickets === 'hitting' ? '#ef4444' : decision?.wickets === 'umpires-call' ? '#f59e0b' : '#22c55e';
    ctx.beginPath(); ctx.arc(X(x), Y(Math.min(y, (ground + 20) / sc)), R * sc, 0, Math.PI * 2);
    ctx.fillStyle = col; ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  } else {
    ctx.fillStyle = '#93a1bd'; ctx.fillText('Ball not heading to the stumps', w / 2, 40);
  }
}

/** Top-down pitch map from the batter's stumps (bottom) to the bowler (top). */
export function drawPitchMap(ctx, w, h, { settings, R, bounce, impact, path = [] }) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#4d7c3a'; ctx.fillRect(0, 0, w, h);
  const L = settings.pitchLength;
  const pitchW = 3.05;
  const sc = Math.min((w - 20) / pitchW, (h - 20) / (L + 1.5));
  const X = x => w / 2 + x * sc, Z = z => h - 14 - (z + 1.2) * sc;
  ctx.fillStyle = '#c8b27a'; ctx.fillRect(X(-pitchW / 2), Z(L + 0.3), pitchW * sc, (L + 1.5) * sc);
  // line of the stumps, full length
  const hw = settings.stumpWidth / 2;
  ctx.fillStyle = COL.zone; ctx.fillRect(X(-hw), Z(L), 2 * hw * sc, L * sc);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
  for (const z of [0, L]) {
    ctx.beginPath(); ctx.moveTo(X(-1.32), Z(z) + (z ? 1.22 * sc : -1.22 * sc)); ctx.lineTo(X(1.32), Z(z) + (z ? 1.22 * sc : -1.22 * sc)); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillRect(X(-hw), Z(z) - 2, 2 * hw * sc, 4);
  }
  const off = offSign(settings);
  ctx.fillStyle = '#e2e8f0'; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(off < 0 ? 'OFF' : 'LEG', 16, h - 4); ctx.fillText(off < 0 ? 'LEG' : 'OFF', w - 16, h - 4);

  polyline(ctx, path.map(([x, , z]) => [X(x), Z(z)]), { color: COL.predicted, width: 2, dash: [4, 4] });
  if (bounce) dot(ctx, [X(bounce[0]), Z(bounce[2])], Math.max(4, R * sc * 2), COL.bounce, '#fff');
  if (impact) dot(ctx, [X(impact[0]), Z(impact[2])], Math.max(4, R * sc * 2), COL.impact, '#fff');
}
