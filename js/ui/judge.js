// Processing screen: track the ball (worker), then judge (main thread).
import { $, registerScreen, go, toast } from './dom.js';
import { runTracking } from '../worker/client.js';
import { cameraFromCalibration } from '../store/calibration.js';
import { analyseDelivery } from '../pipeline/analyse.js';
import { addDecision, updateDecision } from '../store/history.js';
import { state } from '../state.js';

/** (Re)judge the current session from its track. */
export function judge() {
  const s = state.session;
  const track = (s.manualTrack ?? s.track).slice().sort((a, b) => a.t - b.t);
  // Review marks are stored as frame numbers; the analysis wants track indices.
  const overrides = {};
  const o = s.overrides || {};
  if (o.bounceFrame !== undefined) {
    const i = track.findIndex(p => p.frame > o.bounceFrame);
    overrides.bounceIndex = i < 0 ? null : i;
  }
  if (o.impactFrame !== undefined) {
    const i = track.findIndex(p => p.frame >= o.impactFrame);
    overrides.impactIndex = i < 0 ? track.length : i;
  }
  s.result = analyseDelivery({
    P: s.P, track, settings: state.settings, shotOffered: s.shotOffered, overrides,
  });
  const r = s.result;
  const entry = r.ok
    ? {
      verdict: r.verdict, confidence: r.confidence, reason: r.decision.reason,
      pitching: r.decision.pitching, impact: r.decision.impact, wickets: r.decision.wickets,
      shotOffered: s.shotOffered, demo: !!s.demo,
    }
    : { verdict: 'NO DECISION', reason: r.error, demo: !!s.demo };
  if (s.historyId) updateDecision(s.historyId, entry);
  else s.historyId = addDecision(entry);
  return r;
}

export function initJudge() {
  registerScreen('processing', {
    async enter({ frames, crop, size, calThumb, P: demoP, demo = false }) {
      const progress = $('#proc-progress'), step = $('#proc-step');
      progress.value = 0; step.textContent = `Analysing ${frames.length} frames…`;
      if (frames.length < 10) { toast('Not enough video captured yet.'); go('live'); return; }
      const P = demoP ?? cameraFromCalibration(state.cal, state.settings, size.w, size.h, crop);
      state.session = { frames, crop, size, P, demo, shotOffered: true, overrides: {}, manualTrack: null, historyId: null };
      try {
        const out = await runTracking({ frames, P, settings: state.settings, calThumb, crop }, (v, label) => {
          progress.value = v; if (label) step.textContent = label;
        });
        Object.assign(state.session, { frames: out.frames, track: out.track, shifts: out.shifts, roi: out.roi });
      } catch (err) {
        if (err.frames) state.session.frames = err.frames;
        Object.assign(state.session, { track: [], shifts: state.session.frames.map(() => [0, 0]) });
        toast(`Tracking failed: ${err.message}`, 4000);
      }
      step.textContent = 'Judging…';
      progress.value = 1;
      await new Promise(r => setTimeout(r, 30));
      judge();
      go('result');
    },
  });
}
