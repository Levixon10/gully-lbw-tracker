// Live umpiring screen: keep a rolling video buffer and wait for an appeal.
import { $, registerScreen, go, toast, containBox } from './dom.js';
import { startCamera, describe, setZoom } from '../capture/camera.js';
import { FrameBuffer, cropFromPolygon } from '../capture/frameBuffer.js';
import { estimateShift } from '../capture/stabilize.js';
import { cameraFromCalibration } from '../store/calibration.js';
import { base64ToBytes } from '../store/codec.js';
import { corridorPolygon } from '../vision/roi.js';
import { project } from '../geometry/camera.js';
import { state } from '../state.js';
import { keepAwake } from '../capture/wakeLock.js';

let buffer = null;
let timer = 0;
let calThumb = null;

const video = () => $('#live-video');

function overlay() {
  const v = video(), c = $('#live-overlay');
  const { w, h } = containBox(v.videoWidth / v.videoHeight);
  c.width = w; c.height = h; c.style.width = `${w}px`; c.style.height = `${h}px`;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  const P = cameraFromCalibration(state.cal, state.settings, w, h);
  const s = state.settings, hw = s.stumpWidth / 2;
  ctx.strokeStyle = 'rgba(251,191,36,.9)'; ctx.lineWidth = 2;
  const seg = (a, b) => { const p = project(P, a), q = project(P, b); if (p && q) { ctx.beginPath(); ctx.moveTo(...p); ctx.lineTo(...q); ctx.stroke(); } };
  seg([-hw, 0, 0], [-hw, s.stumpHeight, 0]); seg([hw, 0, 0], [hw, s.stumpHeight, 0]); seg([-hw, s.stumpHeight, 0], [hw, s.stumpHeight, 0]);
  ctx.strokeStyle = 'rgba(56,189,248,.5)'; ctx.setLineDash([5, 6]);
  seg([-hw, 0, 0], [-hw, 0, s.pitchLength]); seg([hw, 0, 0], [hw, 0, s.pitchLength]);
  ctx.setLineDash([]);
}

function updateInfo() {
  const d = describe();
  const n = buffer?.frames.length || 0;
  const secs = n > 1 ? buffer.frames[n - 1].t - buffer.frames[0].t : 0;
  $('#live-info').textContent =
    `${Math.round(buffer?.fps || d.fps || 0)} fps · ${d.width}×${d.height} · ${secs.toFixed(1)} s buffered`;
  $('#live-appeal').disabled = secs < 1;
  // steadiness against the calibration frame
  const last = buffer?.frames[n - 1];
  const el = $('#live-steady');
  if (last && calThumb && calThumb.w === last.thumbW) {
    const sh = estimateShift(calThumb.data, last.thumb, last.thumbW, last.thumbH, 10);
    const off = Math.hypot(sh.dx, sh.dy) / last.thumbW;
    el.className = `pill ${off < 0.02 ? 'ok' : 'bad'}`;
    el.textContent = off < 0.02 ? '● steady' : '● re-aim';
  }
}

function appeal() {
  if (!buffer) return;
  buffer.stop();
  const frames = buffer.take();
  if (navigator.vibrate) navigator.vibrate(60);
  go('processing', { frames, crop: buffer.crop, size: buffer.size, calThumb });
}

export function initLive() {
  $('#live-appeal').addEventListener('click', appeal);
  addEventListener('resize', () => { if (buffer) overlay(); });

  registerScreen('live', {
    async enter() {
      if (!state.cal) { toast('Calibrate the stumps first.'); go('calibrate'); return; }
      const v = video();
      const info = await startCamera(v);
      if (state.cal.zoom && state.cal.zoom !== 1) await setZoom(state.cal.zoom);
      if (info.width && state.cal.videoW && Math.abs(info.width / info.height - state.cal.videoW / state.cal.videoH) > 0.02) {
        toast('Camera shape changed since calibration — please recalibrate.', 4000);
      }
      const t = state.cal.thumb;
      calThumb = t ? { w: t.w, h: t.h, data: base64ToBytes(t.data) } : null;
      const Pv = cameraFromCalibration(state.cal, state.settings, v.videoWidth, v.videoHeight);
      const crop = cropFromPolygon(corridorPolygon(Pv, { zMax: state.settings.pitchLength + 1, halfWidth: 1.8 }), v.videoWidth, v.videoHeight);
      buffer = new FrameBuffer({ seconds: state.settings.bufferSeconds, crop, budgetMB: state.settings.memoryMB ?? 150 });
      buffer.start(v, info.fps || 30);
      keepAwake();
      overlay();
      clearInterval(timer);
      timer = setInterval(updateInfo, 500);
    },
    leave() {
      clearInterval(timer);
      buffer?.stop();
      video().pause();
    },
  });
}
