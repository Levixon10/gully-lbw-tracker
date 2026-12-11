// Result screen: verdict, confidence, the three checks and the replay.
import { $, registerScreen, go } from './dom.js';
import { drawReplay, drawStumpsView, drawPitchMap } from './draw.js';
import { judge } from './judge.js';
import { state } from '../state.js';
import { announce } from './speak.js';
import { shareDecision } from './share.js';

const LABELS = {
  'in-line': 'In line', 'outside-off': 'Outside off', 'outside-leg': 'Outside leg', 'full-toss': 'Full toss',
  'umpires-call': "Umpire's call", hitting: 'Hitting', missing: 'Missing',
};

let frameIndex = 0;
let playing = 0;

function checkClass(kind, value) {
  if (value === 'umpires-call') return 'uc';
  const good = { pitching: ['in-line', 'outside-off', 'full-toss'], impact: ['in-line', 'outside-off'], wickets: ['hitting'] }[kind];
  return good.includes(value) ? 'good' : 'bad';
}

function renderSummary() {
  const r = state.session.result;
  const v = $('#res-verdict');
  if (!r.ok) {
    v.textContent = 'NO DECISION'; v.className = 'verdict';
    $('#res-conf').textContent = '–';
    $('#res-reason').textContent = r.error;
    for (const k of ['pitching', 'impact', 'wickets']) $(`#chk-${k} b`).textContent = '–';
    $('#res-quality').textContent = `${state.session.track.length} ball positions found. Use “Review track” to mark the ball by hand.`;
    return;
  }
  v.textContent = r.verdict;
  v.className = `verdict ${r.verdict === 'OUT' ? 'out' : 'notout'}`;
  $('#res-conf').textContent = `${Math.round(r.confidence * 100)}%`;
  $('#res-reason').textContent = r.decision.reason;
  for (const k of ['pitching', 'impact', 'wickets']) {
    const el = $(`#chk-${k}`);
    el.className = `check ${checkClass(k, r.decision[k])}`;
    el.querySelector('b').textContent = LABELS[r.decision[k]] || r.decision[k];
  }
  const g = r.geometry;
  const bits = [
    `Tracked ${r.fit.used} points (fit error ${r.fit.rmsPx.toFixed(1)} px)`,
    g.bounce ? `pitched ${(state.settings.pitchLength - g.bounce[2]).toFixed(1)} m from the bowler` : 'full toss',
    `impact ${g.predictionDistance.toFixed(1)} m in front of the stumps`,
    `track quality ${Math.round(r.quality * 100)}%`,
    `${Math.round(r.pOut * 100)}% of simulated paths say OUT`,
  ];
  if (state.session.demo) bits.push('DEMO delivery');
  $('#res-quality').textContent = bits.join(' · ');
}

function renderReplay() {
  const s = state.session;
  const f = s.frames[frameIndex];
  if (!f) return;
  const c = $('#res-replay');
  const cssW = c.clientWidth || 560;
  const scale = cssW / f.image.width;
  const h = Math.round(f.image.height * scale);
  if (c.width !== Math.round(cssW) || c.height !== h) { c.width = Math.round(cssW); c.height = h; }
  drawReplay(c.getContext('2d'), {
    image: f.image, w: c.width, h: c.height, scale, P: s.P, result: s.result, t: f.t,
    shift: s.shifts?.[frameIndex] || [0, 0], settings: state.settings,
  });
}

function renderViews() {
  const r = state.session.result;
  const sc = $('#res-stumps'), pc = $('#res-pitch');
  const R = r.R ?? 0.035;
  drawStumpsView(sc.getContext('2d'), sc.width, sc.height, {
    settings: state.settings, R, atStumps: r.ok ? r.geometry.atStumps : null, cloud: r.cloud || [], decision: r.decision,
  });
  drawPitchMap(pc.getContext('2d'), pc.width, pc.height, {
    settings: state.settings, R, bounce: r.ok ? r.geometry.bounce : null, impact: r.ok ? r.geometry.impact : null,
    path: r.ok ? r.geometry.predictedPath : [],
  });
}

function renderAll() {
  renderSummary(); renderViews(); renderReplay();
  const scrub = $('#res-scrub');
  scrub.max = state.session.frames.length - 1;
  scrub.value = frameIndex;
}

function play() {
  cancelAnimationFrame(playing);
  const frames = state.session.frames;
  const start = performance.now(), t0 = frames[0].t;
  const step = now => {
    // replay at quarter speed so the ball is easy to follow
    const t = t0 + (now - start) / 1000 / 4;
    while (frameIndex < frames.length - 1 && frames[frameIndex + 1].t <= t) frameIndex++;
    $('#res-scrub').value = frameIndex;
    renderReplay();
    if (frameIndex < frames.length - 1) playing = requestAnimationFrame(step);
  };
  frameIndex = 0;
  playing = requestAnimationFrame(step);
}

export function initResult() {
  $('#res-scrub').addEventListener('input', e => { cancelAnimationFrame(playing); frameIndex = +e.target.value; renderReplay(); });
  $('#res-play').addEventListener('click', play);
  $('#res-share').addEventListener('click', shareDecision);
  $('#res-shot').addEventListener('change', e => {
    state.session.shotOffered = e.target.checked;
    judge(); renderAll();
  });
  $('#res-review').addEventListener('click', () => go('review'));
  addEventListener('resize', () => { if (state.session?.result) renderReplay(); });

  registerScreen('result', {
    enter(_, prev) {
      $('#res-shot').checked = state.session.shotOffered;
      // start the replay a little before the ball is first seen
      const first = state.session.track[0];
      frameIndex = first ? Math.max(0, first.frame - 5) : 0;
      renderAll();
      if (prev === 'processing') { play(); announce(state.session.result, state.settings.speak); }
    },
    leave() { cancelAnimationFrame(playing); },
  });
}
