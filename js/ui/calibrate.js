// Calibration screen: freeze a frame, then tap the stumps and the near marks.
import { $, registerScreen, go, toast, containBox } from './dom.js';
import { startCamera, setZoom } from '../capture/camera.js';
import { CAL_POINTS, saveCalibration, cameraFromCalibration } from '../store/calibration.js';
import { cameraCenter, project } from '../geometry/camera.js';
import { bytesToBase64 } from '../store/codec.js';
import { state, refreshStored } from '../state.js';

const THUMB_W = 160;
let frozen = null;      // canvas holding the frozen video frame (full resolution)
let points = {};
let order = [];
let hover = null;       // finger position while dragging (normalised)
let currentZoom = 1;    // camera zoom at calibration (must match while umpiring)

const video = () => $('#cal-video');
const canvas = () => $('#cal-canvas');

function layout() {
  const v = video();
  const aspect = (v.videoWidth || 16) / (v.videoHeight || 9);
  const { w, h } = containBox(aspect);
  const c = canvas();
  c.width = w; c.height = h;
  c.style.width = `${w}px`; c.style.height = `${h}px`;
}

function stepText() {
  const next = CAL_POINTS.find(p => !points[p.id]);
  if (!frozen) return 'Aim down the pitch so both sets of stumps are in view, then freeze.';
  if (!next) return 'All set — check the yellow lines sit on the stumps, then Save.';
  return `Tap: ${next.label}`;
}

function draw() {
  const c = canvas(), ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  if (frozen) ctx.drawImage(frozen, 0, 0, c.width, c.height);
  const P = ([u, v]) => [u * c.width, v * c.height];
  ctx.lineWidth = 2;
  // lines joining the stump points
  const line = (a, b, col) => {
    if (!points[a] || !points[b]) return;
    ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(...P(points[a])); ctx.lineTo(...P(points[b])); ctx.stroke();
  };
  line('bBaseL', 'bTopL', '#fbbf24'); line('bBaseR', 'bTopR', '#fbbf24');
  line('bTopL', 'bTopR', '#fbbf24'); line('bBaseL', 'bBaseR', '#fbbf24');
  line('nearL', 'nearR', '#38bdf8'); line('bBaseL', 'nearL', '#38bdf855'); line('bBaseR', 'nearR', '#38bdf855');
  for (const id of order) {
    const [x, y] = P(points[id]);
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  // preview: the corridor of the stumps line projected with the new camera
  if (order.length === CAL_POINTS.length) {
    try {
      const Pm = cameraFromCalibration({ points }, state.settings, c.width, c.height);
      const hw = state.settings.stumpWidth / 2, L = state.settings.pitchLength;
      ctx.setLineDash([6, 6]); ctx.strokeStyle = '#22c55e';
      for (const x of [-hw, hw]) {
        const a = project(Pm, [x, 0, 0]), b = project(Pm, [x, 0, L]);
        if (a && b) { ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
      }
      ctx.setLineDash([]);
    } catch { /* shown on save */ }
  }
  $('#cal-step').textContent = stepText();
  $('#cal-undo').disabled = !order.length && !frozen;
  $('#cal-save').classList.toggle('hidden', order.length !== CAL_POINTS.length);
  $('#cal-freeze').classList.toggle('hidden', !!frozen);
  drawLoupe();
}

function drawLoupe() {
  const loupe = $('#cal-loupe');
  if (!hover || !frozen) { loupe.classList.add('hidden'); return; }
  loupe.classList.remove('hidden');
  const c = canvas(), rect = c.getBoundingClientRect();
  const px = rect.left + hover[0] * rect.width, py = rect.top + hover[1] * rect.height;
  loupe.style.left = `${Math.min(innerWidth - 170, Math.max(10, px - 80))}px`;
  loupe.style.top = `${py - 200 < 10 ? py + 40 : py - 200}px`;
  const ctx = loupe.getContext('2d');
  const zoom = 4, sw = 160 / zoom * frozen.width / rect.width;
  const sx = hover[0] * frozen.width - sw / 2, sy = hover[1] * frozen.height - sw / 2;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 160, 160);
  ctx.drawImage(frozen, sx, sy, sw, sw, 0, 0, 160, 160);
  ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(80, 60); ctx.lineTo(80, 100); ctx.moveTo(60, 80); ctx.lineTo(100, 80); ctx.stroke();
}

function norm(e) {
  const r = canvas().getBoundingClientRect();
  return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
}

function freeze() {
  const v = video();
  frozen = document.createElement('canvas');
  frozen.width = v.videoWidth; frozen.height = v.videoHeight;
  frozen.getContext('2d').drawImage(v, 0, 0);
  v.pause();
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
    toast(`Calibration looks off (camera at ${C[2].toFixed(1)} m, ${C[1].toFixed(1)} m high). Check the taps or the pitch length setting.`, 5000);
    return;
  }
  saveCalibration({ points, videoW: frozen.width, videoH: frozen.height, thumb: thumbOf(frozen), camera: C, zoom: currentZoom });
  refreshStored();
  toast(`Saved. Camera is ${(C[2] - s.pitchLength).toFixed(1)} m behind the bowler's stumps, ${C[1].toFixed(1)} m high.`, 3500);
  go('live');
}

export function initCalibrate() {
  const c = canvas();
  c.addEventListener('pointerdown', e => { if (frozen) { hover = norm(e); c.setPointerCapture(e.pointerId); draw(); } });
  c.addEventListener('pointermove', e => { if (hover) { hover = norm(e); drawLoupe(); } });
  c.addEventListener('pointerup', e => {
    if (!hover) return;
    const next = CAL_POINTS.find(p => !points[p.id]);
    if (next) { points[next.id] = norm(e); order.push(next.id); }
    hover = null; draw();
  });
  $('#cal-freeze').addEventListener('click', freeze);
  $('#cal-undo').addEventListener('click', () => {
    if (order.length) delete points[order.pop()];
    else { frozen = null; video().play(); }
    draw();
  });
  $('#cal-save').addEventListener('click', save);
  $('#cal-zoom').addEventListener('input', async e => {
    if (frozen) return;
    currentZoom = +e.target.value;
    await setZoom(currentZoom);
  });
  addEventListener('resize', () => { layout(); draw(); });

  registerScreen('calibrate', {
    async enter() {
      frozen = null; points = {}; order = []; hover = null;
      const info = await startCamera(video());
      // Zoom makes the far stumps bigger (better tracking). It is saved with
      // the calibration because the geometry depends on it.
      const wrap = $('#cal-zoom-wrap'), z = $('#cal-zoom');
      if (info.zoomRange) {
        wrap.classList.remove('hidden');
        z.min = info.zoomRange.min; z.max = Math.min(info.zoomRange.max, 4); z.step = info.zoomRange.step || 0.1;
        currentZoom = info.zoom || 1; z.value = currentZoom;
      } else wrap.classList.add('hidden');
      layout(); draw();
    },
    leave() { video().pause(); },
  });
}
