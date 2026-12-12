// Calibration screen: enter the pitch size, freeze a frame, then tap the
// stumps and the near marks. The frozen frame can be zoomed (pinch, wheel or
// the +/− buttons) and panned (two fingers) so the taps land exactly, and any
// dot can be dragged to fine-tune it.
import { $, registerScreen, go, toast, containBox } from './dom.js';
import { startCamera, setZoom } from '../capture/camera.js';
import { CAL_POINTS, calPointLabel, saveCalibration, cameraFromCalibration } from '../store/calibration.js';
import { saveSettings } from '../store/settings.js';
import { pitchSnapshot, describePitch } from '../store/pitch.js';
import { editPitchSize } from './pitchSize.js';
import { cameraCenter, project } from '../geometry/camera.js';
import { bytesToBase64 } from '../store/codec.js';
import { state, refreshStored } from '../state.js';

const THUMB_W = 160;
const MAX_VIEW_ZOOM = 12;
const HIT_PX = 22;          // finger distance (CSS px) that grabs an existing dot
const DRAG_START_PX = 6;    // a dot is only moved once the finger travels this far
const PAN_MARGIN = 0.25;    // how far (screen fraction) the zoomed picture may slide past its edge

let frozen = null;      // canvas holding the frozen video frame (full resolution)
let points = {};
let order = [];
let hover = null;       // finger position while placing/dragging (normalised image coords)
let dragging = null;    // id of the dot being moved, if any
let grab = null;        // { id, x, y }: finger went down on a dot; becomes a drag once it moves
let currentZoom = 1;    // camera zoom at calibration (must match while umpiring)
// What part of the frozen frame is on screen: top-left (x, y) and scale s,
// all in normalised image coordinates (s = 1 shows the whole frame).
let view = { x: 0, y: 0, s: 1 };
const pointers = new Map();   // active pointers -> {x, y} in CSS px relative to the canvas
let pinch = null;             // { d0, mid0 (image coords), s0 }
let gestureCancelled = false; // a pinch happened: do not place a dot when fingers lift

const video = () => $('#cal-video');
const canvas = () => $('#cal-canvas');
const dpr = () => Math.min(2, window.devicePixelRatio || 1);

function layout() {
  const v = video();
  const aspect = (v.videoWidth || 16) / (v.videoHeight || 9);
  const { w, h } = containBox(aspect);
  const c = canvas();
  c.width = Math.round(w * dpr()); c.height = Math.round(h * dpr());
  c.style.width = `${w}px`; c.style.height = `${h}px`;
}

// ---- view transform ---------------------------------------------------------

function clampView() {
  view.s = Math.min(MAX_VIEW_ZOOM, Math.max(1, view.s));
  // The picture may slide a quarter of the screen past its edges, so a stump
  // at the very bottom can be brought up clear of the buttons.
  const span = 1 / view.s, m = PAN_MARGIN / view.s;
  view.x = Math.min(1 - span + m, Math.max(-m, view.x));
  view.y = Math.min(1 - span + m, Math.max(-m, view.y));
}

/** Normalised image coords -> canvas backing pixels. */
function toScreen([u, v]) {
  const c = canvas();
  return [(u - view.x) * view.s * c.width, (v - view.y) * view.s * c.height];
}

/** CSS px relative to the canvas -> normalised image coords. */
function toImage(px, py) {
  const r = canvas().getBoundingClientRect();
  const u = view.x + px / r.width / view.s, v = view.y + py / r.height / view.s;
  return [Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))];
}

/** Zoom by `factor`, keeping the image point under (px, py) CSS px still. */
function zoomAt(factor, px, py) {
  const r = canvas().getBoundingClientRect();
  const [u, v] = toImage(px, py);
  view.s *= factor;
  clampView();
  view.x = u - px / r.width / view.s;
  view.y = v - py / r.height / view.s;
  clampView();
  draw();
}

function zoomCentre(factor) {
  const r = canvas().getBoundingClientRect();
  zoomAt(factor, r.width / 2, r.height / 2);
}

function resetView() { view = { x: 0, y: 0, s: 1 }; }

// ---- drawing ----------------------------------------------------------------

function stepText() {
  const next = CAL_POINTS.find(p => !points[p.id]);
  if (!frozen) return 'Aim down the pitch so both sets of stumps are in view, then freeze.';
  if (!next) return 'All set — check the yellow lines sit on the stumps (drag a dot to adjust), then Save.';
  const tip = view.s > 1 ? '' : ' · pinch or 🔍+ to zoom';
  return `Tap: ${calPointLabel(next, state.settings)}${tip}`;
}

function draw() {
  const c = canvas(), ctx = c.getContext('2d');
  const k = dpr();
  ctx.clearRect(0, 0, c.width, c.height);
  if (frozen) {
    const fw = frozen.width, fh = frozen.height;
    ctx.imageSmoothingEnabled = view.s < 4;
    // draw the visible part of the frame; outside the frame stays black
    const [x0, y0] = toScreen([0, 0]), [x1, y1] = toScreen([1, 1]);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(frozen, x0, y0, x1 - x0, y1 - y0);
  }
  ctx.lineWidth = 2 * k;
  const line = (a, b, col) => {
    if (!points[a] || !points[b]) return;
    ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(...toScreen(points[a])); ctx.lineTo(...toScreen(points[b])); ctx.stroke();
  };
  line('bBaseL', 'bTopL', '#fbbf24'); line('bBaseR', 'bTopR', '#fbbf24');
  line('bTopL', 'bTopR', '#fbbf24'); line('bBaseL', 'bBaseR', '#fbbf24');
  line('nearL', 'nearR', '#38bdf8'); line('bBaseL', 'nearL', '#38bdf855'); line('bBaseR', 'nearR', '#38bdf855');
  for (const id of order) {
    const [x, y] = toScreen(points[id]);
    ctx.fillStyle = id === dragging ? '#fbbf24' : '#ef4444';
    ctx.beginPath(); ctx.arc(x, y, 5 * k, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * k; ctx.stroke();
  }
  // preview: the stumps corridor projected with the new camera
  if (order.length === CAL_POINTS.length) {
    try {
      const Pm = cameraFromCalibration({ points }, state.settings, 1, 1);
      const hw = state.settings.stumpWidth / 2, L = state.settings.pitchLength;
      ctx.setLineDash([6 * k, 6 * k]); ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2 * k;
      for (const x of [-hw, hw]) {
        const a = project(Pm, [x, 0, 0]), b = project(Pm, [x, 0, L]);
        if (a && b) { ctx.beginPath(); ctx.moveTo(...toScreen(a)); ctx.lineTo(...toScreen(b)); ctx.stroke(); }
      }
      ctx.setLineDash([]);
    } catch { /* shown on save */ }
  }
  $('#cal-step').textContent = stepText();
  $('#cal-undo').disabled = !order.length && !frozen;
  $('#cal-save').classList.toggle('hidden', order.length !== CAL_POINTS.length);
  $('#cal-freeze').classList.toggle('hidden', !!frozen);
  $('#cal-view').classList.toggle('hidden', !frozen);
  $('#cal-zoom-label').textContent = `${view.s < 10 ? view.s.toFixed(1) : Math.round(view.s)}×`;
  $('#cal-zoom-wrap').classList.toggle('hidden', !!frozen || !$('#cal-zoom-wrap').dataset.ok);
  $('#cal-pitch-btn').textContent = `📏 ${state.settings.pitchLength.toFixed(1)} m`;
  drawLoupe();
}

function drawLoupe() {
  const loupe = $('#cal-loupe');
  if (!hover || !frozen) { loupe.classList.add('hidden'); return; }
  loupe.classList.remove('hidden');
  const rect = canvas().getBoundingClientRect();
  const [hx, hy] = toScreen(hover).map(v => v / dpr());
  const px = rect.left + hx, py = rect.top + hy;
  loupe.style.left = `${Math.min(innerWidth - 170, Math.max(10, px - 80))}px`;
  loupe.style.top = `${py - 200 < 10 ? py + 40 : py - 200}px`;
  const ctx = loupe.getContext('2d');
  // 4x on top of the view zoom, but never fewer than 12 source pixels across
  const sw = Math.max(12, 160 / 4 * frozen.width / (rect.width * view.s));
  const sx = hover[0] * frozen.width - sw / 2, sy = hover[1] * frozen.height - sw / 2;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 160, 160);
  ctx.drawImage(frozen, sx, sy, sw, sw, 0, 0, 160, 160);
  ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(80, 60); ctx.lineTo(80, 100); ctx.moveTo(60, 80); ctx.lineTo(100, 80); ctx.stroke();
}

// ---- pointer handling -------------------------------------------------------

function local(e) {
  const r = canvas().getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

/** The placed dot nearest to (px, py) CSS px, if within reach. */
function hitDot(px, py) {
  let best = null, bestD = HIT_PX;
  for (const id of order) {
    const [x, y] = toScreen(points[id]).map(v => v / dpr());
    const d = Math.hypot(x - px, y - py);
    if (d < bestD) { best = id; bestD = d; }
  }
  return best;
}

function startPinch() {
  const [a, b] = [...pointers.values()];
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  pinch = { d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), mid0: toImage(mid.x, mid.y), s0: view.s };
  hover = null; dragging = null; grab = null; gestureCancelled = true;
}

function movePinch() {
  const [a, b] = [...pointers.values()];
  const r = canvas().getBoundingClientRect();
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  view.s = pinch.s0 * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d0;
  clampView();
  // keep the image point that started under the fingers' midpoint under it
  view.x = pinch.mid0[0] - mid.x / r.width / view.s;
  view.y = pinch.mid0[1] - mid.y / r.height / view.s;
  clampView();
  draw();
}

function onDown(e) {
  if (!frozen) return;
  canvas().setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, local(e));
  if (pointers.size === 2) { startPinch(); draw(); return; }
  if (pointers.size > 2) return;
  gestureCancelled = false;
  const p = local(e);
  // On a dot: a drag moves it, a plain tap still places the next point
  // (stump dots sit very close together when zoomed out).
  const id = hitDot(p.x, p.y);
  grab = id ? { id, x: p.x, y: p.y, start: points[id] } : null;
  dragging = null;
  hover = toImage(p.x, p.y);
  draw();
}

function onMove(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, local(e));
  if (pinch && pointers.size >= 2) { movePinch(); return; }
  if (!hover || gestureCancelled) return;
  const p = local(e);
  if (grab && !dragging && Math.hypot(p.x - grab.x, p.y - grab.y) > DRAG_START_PX) {
    dragging = grab.id;
    hover = points[dragging];
  }
  if (dragging) {
    // move the dot by the finger's motion (it need not sit under the finger)
    const a = toImage(grab.x, grab.y), b = toImage(p.x, p.y);
    points[dragging] = [Math.min(1, Math.max(0, grab.start[0] + b[0] - a[0])), Math.min(1, Math.max(0, grab.start[1] + b[1] - a[1]))];
    hover = points[dragging];
    draw();
  } else { hover = toImage(p.x, p.y); drawLoupe(); }
}

function onUp(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (pointers.size > 0) return;          // wait for every finger to lift
  if (!gestureCancelled && hover && !dragging && e.type === 'pointerup') {
    const next = CAL_POINTS.find(p => !points[p.id]);
    if (next) { points[next.id] = hover; order.push(next.id); }
  }
  hover = null; dragging = null; grab = null; gestureCancelled = false;
  draw();
}

function onWheel(e) {
  if (!frozen) return;
  e.preventDefault();
  const p = local(e);
  zoomAt(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
}

// ---- actions ----------------------------------------------------------------

function freeze() {
  const v = video();
  frozen = document.createElement('canvas');
  frozen.width = v.videoWidth; frozen.height = v.videoHeight;
  frozen.getContext('2d').drawImage(v, 0, 0);
  v.pause();
  resetView();
  draw();
}

function thumbOf(src) {
  const w = THUMB_W, h = Math.round(THUMB_W * src.height / src.width);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Uint8Array(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  return { w, h, data: bytesToBase64(g) };
}

function save() {
  const s = state.settings;
  let P;
  try {
    P = cameraFromCalibration({ points }, s, frozen.width, frozen.height);
  } catch {
    toast('Those points do not make sense — please redo the calibration.', 4000);
    return;
  }
  const C = cameraCenter(P);
  if (!(C[2] > s.pitchLength * 0.6 && C[1] > 0.2 && C[1] < 4)) {
    toast(`Calibration looks off (camera at ${C[2].toFixed(1)} m, ${C[1].toFixed(1)} m high). Check the taps or the pitch size (📏).`, 5000);
    return;
  }
  saveCalibration({ points, videoW: frozen.width, videoH: frozen.height, thumb: thumbOf(frozen), camera: C, zoom: currentZoom, pitch: pitchSnapshot(s) });
  refreshStored();
  toast(`Saved. Camera is ${(C[2] - s.pitchLength).toFixed(1)} m behind the bowler's stumps, ${C[1].toFixed(1)} m high.`, 3500);
  go('live');
}

async function askPitchSize() {
  const sheet = $('#cal-pitch');
  sheet.classList.remove('hidden');
  const next = await editPitchSize($('#cal-pitch-card'), state.settings);
  sheet.classList.add('hidden');
  saveSettings(next); refreshStored();
  toast(describePitch(state.settings));
  draw();
}

export function initCalibrate() {
  const c = canvas();
  c.addEventListener('pointerdown', onDown);
  c.addEventListener('pointermove', onMove);
  c.addEventListener('pointerup', onUp);
  c.addEventListener('pointercancel', onUp);
  c.addEventListener('wheel', onWheel, { passive: false });
  c.addEventListener('dblclick', e => { if (frozen) { const p = local(e); zoomAt(view.s > 1 ? 1 / view.s : 3, p.x, p.y); } });
  $('#cal-freeze').addEventListener('click', freeze);
  $('#cal-undo').addEventListener('click', () => {
    if (order.length) delete points[order.pop()];
    else { frozen = null; resetView(); video().play(); }
    draw();
  });
  $('#cal-save').addEventListener('click', save);
  $('#cal-zoom-in').addEventListener('click', () => zoomCentre(1.6));
  $('#cal-zoom-out').addEventListener('click', () => zoomCentre(1 / 1.6));
  $('#cal-zoom-fit').addEventListener('click', () => { resetView(); draw(); });
  $('#cal-pitch-btn').addEventListener('click', askPitchSize);
  $('#cal-zoom').addEventListener('input', async e => {
    if (frozen) return;
    currentZoom = +e.target.value;
    await setZoom(currentZoom);
  });
  addEventListener('resize', () => { layout(); draw(); });

  registerScreen('calibrate', {
    async enter() {
      frozen = null; points = {}; order = []; hover = null; dragging = null; pointers.clear(); pinch = null;
      resetView();
      const info = await startCamera(video());
      // Camera zoom makes the far stumps bigger (better tracking). It is saved
      // with the calibration because the geometry depends on it.
      const wrap = $('#cal-zoom-wrap'), z = $('#cal-zoom');
      if (info.zoomRange) {
        wrap.dataset.ok = '1';
        z.min = info.zoomRange.min; z.max = Math.min(info.zoomRange.max, 4); z.step = info.zoomRange.step || 0.1;
        currentZoom = info.zoom || 1; z.value = currentZoom;
      } else delete wrap.dataset.ok;
      layout(); draw();
      askPitchSize();
    },
    leave() { video().pause(); $('#cal-pitch').classList.add('hidden'); },
  });
}
