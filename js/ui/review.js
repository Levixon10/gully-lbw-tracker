// Review screen: step through frames, fix the ball position by hand, and
// mark the bounce and impact frames, then re-judge.
import { $, registerScreen, go, toast, containBox } from './dom.js';
import { drawImageData } from './draw.js';
import { judge } from './judge.js';
import { state } from '../state.js';

let idx = 0;
let work = [];          // editable copy of the track (steadied coordinates)
let scale = 1;

const canvas = () => $('#rev-canvas');
const S = () => state.session;
const shiftOf = f => S().shifts?.[f] || [0, 0];

function pointAt(frame) { return work.find(p => p.frame === frame); }

function render() {
  const s = S(), f = s.frames[idx];
  const c = canvas();
  const { w, h } = containBox(f.image.width / f.image.height);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; c.style.width = `${w}px`; c.style.height = `${h}px`; }
  scale = w / f.image.width;
  const ctx = c.getContext('2d');
  drawImageData(ctx, f.image, w, h);
  const sh = shiftOf(idx);
  for (const p of work) {
    const x = (p.x + sh[0]) * scale, y = (p.y + sh[1]) * scale;
    const cur = p.frame === idx;
    ctx.beginPath(); ctx.arc(x, y, cur ? 9 : 3, 0, Math.PI * 2);
    ctx.strokeStyle = cur ? '#fbbf24' : 'rgba(56,189,248,.8)'; ctx.lineWidth = cur ? 2.5 : 1.5; ctx.stroke();
  }
  const o = s.overrides;
  const tags = [];
  if (o.bounceFrame === idx) tags.push('BOUNCE');
  if (o.impactFrame === idx) tags.push('IMPACT');
  const p = pointAt(idx);
  $('#rev-info').textContent =
    `Frame ${idx + 1}/${s.frames.length} · ${(s.frames[idx].t - s.frames[0].t).toFixed(3)} s · ` +
    `${p ? 'ball marked' : 'no ball — tap to mark'}${tags.length ? ' · ' + tags.join(' + ') : ''}`;
  $('#rev-scrub').value = idx;
}

function setIdx(i) { idx = Math.max(0, Math.min(S().frames.length - 1, i)); render(); }

function tap(e) {
  const r = canvas().getBoundingClientRect();
  const sh = shiftOf(idx);
  const x = (e.clientX - r.left) / scale - sh[0], y = (e.clientY - r.top) / scale - sh[1];
  const near = work.filter(p => Math.abs(p.frame - idx) <= 3 && p.r).map(p => p.r);
  const rr = near.length ? near.reduce((a, b) => a + b) / near.length : 0;
  work = work.filter(p => p.frame !== idx);
  work.push({ t: S().frames[idx].t, x, y, r: rr, frame: idx, manual: true });
  work.sort((a, b) => a.frame - b.frame);
  render();
}

export function initReview() {
  canvas().addEventListener('click', tap);
  $('#rev-prev').addEventListener('click', () => setIdx(idx - 1));
  $('#rev-next').addEventListener('click', () => setIdx(idx + 1));
  $('#rev-scrub').addEventListener('input', e => setIdx(+e.target.value));
  $('#rev-del').addEventListener('click', () => { work = work.filter(p => p.frame !== idx); render(); });
  $('#rev-bounce').addEventListener('click', () => {
    const o = S().overrides;
    o.bounceFrame = o.bounceFrame === idx ? undefined : idx;
    render();
  });
  $('#rev-impact').addEventListener('click', () => {
    const o = S().overrides;
    o.impactFrame = o.impactFrame === idx ? undefined : idx;
    render();
  });
  $('#rev-apply').addEventListener('click', () => {
    if (work.length < 5) { toast('Mark the ball in at least 5 frames.'); return; }
    S().manualTrack = work.map(p => ({ ...p }));
    judge();
    go('result');
  });
  addEventListener('keydown', e => {
    if (!$('#screen-review').classList.contains('active')) return;
    if (e.key === 'ArrowLeft') setIdx(idx - 1);
    if (e.key === 'ArrowRight') setIdx(idx + 1);
  });

  registerScreen('review', {
    enter() {
      const s = S();
      work = (s.manualTrack ?? s.track).map(p => ({ ...p }));
      $('#rev-scrub').max = s.frames.length - 1;
      idx = work.length ? work[Math.floor(work.length / 2)].frame : 0;
      render();
    },
  });
}
