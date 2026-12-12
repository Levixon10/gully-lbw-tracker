// "Pitch size" sheet: the umpire enters the real size of *this* pitch and
// these stumps (any units), so the geometry works on any ground.
import { $ } from './dom.js';
import { UNITS, PITCH_PRESETS, STUMP_PRESETS, toMetres, fromMetres, stumpPresetId, validatePitch, describePitch } from '../store/pitch.js';

const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

const TEMPLATE = `
  <h2>📏 Pitch size</h2>
  <p class="muted small">Measure this pitch, stump to stump (middle of one set of stumps to the middle of the other). Any units are fine, and pacing it out works too.</p>
  <div class="chips" id="ps-presets"></div>
  <div class="field-row">
    <label class="grow">Pitch length<input id="ps-length" type="number" inputmode="decimal" step="0.01" min="1"></label>
    <label>Unit<select id="ps-unit"></select></label>
  </div>
  <div id="ps-step-row" class="field-row hidden">
    <label class="grow">One of my steps is (m)<input id="ps-step" type="number" inputmode="decimal" step="0.01" min="0.3" max="1.5"></label>
  </div>
  <div id="ps-step-hint" class="hint hidden">Tip: walk 10 normal steps next to a tape or a known 22 yd pitch once to find your step. A normal walking step is about 0.75–0.85 m.</div>
  <div class="hint" id="ps-metres"></div>

  <h3>Stumps</h3>
  <label>Type<select id="ps-stumps"></select></label>
  <div class="field-row">
    <label class="grow">Width (cm)<input id="ps-sw" type="number" inputmode="decimal" step="0.5" min="5" max="100"></label>
    <label class="grow">Height (cm)<input id="ps-sh" type="number" inputmode="decimal" step="0.5" min="20" max="150"></label>
  </div>
  <div class="hint">Width = outside edge to outside edge. Height = ground to the top (bails).</div>

  <h3>Bowler's end marks</h3>
  <label class="radio"><input type="radio" name="ps-near" value="bowler"> The bases of the bowler's stumps (same size as the batter's)</label>
  <label class="radio"><input type="radio" name="ps-near" value="custom"> Two other marks I measured (shoes, bricks, a crease…)</label>
  <div id="ps-near-custom" class="hidden">
    <div class="field-row">
      <label class="grow">Distance from batter's stumps (<span class="ps-u">m</span>)<input id="ps-nd" type="number" inputmode="decimal" step="0.01" min="0.5"></label>
      <label class="grow">Gap between them (cm)<input id="ps-nw" type="number" inputmode="decimal" step="1" min="5" max="500"></label>
    </div>
    <div class="hint">Put the two marks across the pitch, side by side, at the same distance. Further apart and further away is more accurate.</div>
  </div>
  <p id="ps-error" class="error hidden"></p>
  <div class="row"><button id="ps-done" class="pill primary">Continue ➜</button></div>
`;

/**
 * Show the sheet inside `root`. Resolves with the updated settings (metres)
 * when the umpire presses Continue.
 */
export function editPitchSize(root, settings) {
  root.innerHTML = TEMPLATE;
  root.classList.remove('hidden');
  const s = { ...settings };
  const el = id => $(`#${id}`, root);

  for (const [v, u] of Object.entries(UNITS)) el('ps-unit').append(new Option(u.label, v, false, v === s.lengthUnit));
  for (const p of STUMP_PRESETS) el('ps-stumps').append(new Option(p.label, p.id));
  for (const p of PITCH_PRESETS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = p.label; b.dataset.m = p.length;
    el('ps-presets').append(b);
  }

  const unit = () => el('ps-unit').value;
  const stepSettings = () => ({ stepLength: parseFloat(el('ps-step').value) || s.stepLength });
  const show = () => {
    el('ps-length').value = round(fromMetres(s.pitchLength, unit(), stepSettings()), unit() === 'steps' ? 1 : 2);
    el('ps-nd').value = round(fromMetres(s.nearRefDistance, unit(), stepSettings()), 2);
    root.querySelectorAll('.ps-u').forEach(x => { x.textContent = UNITS[unit()].short; });
  };
  const metresText = () => {
    const isSteps = unit() === 'steps';
    el('ps-step-row').classList.toggle('hidden', !isSteps);
    el('ps-step-hint').classList.toggle('hidden', !isSteps);
    el('ps-metres').textContent = unit() === 'm' ? '' : `= ${s.pitchLength.toFixed(2)} m`;
    root.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', Math.abs(+c.dataset.m - s.pitchLength) < 0.01));
  };
  const readLength = () => {
    const v = parseFloat(el('ps-length').value);
    if (Number.isFinite(v) && v > 0) s.pitchLength = round(toMetres(v, unit(), stepSettings()), 3);
    metresText();
  };
  const showStumps = () => {
    el('ps-stumps').value = stumpPresetId(s);
    el('ps-sw').value = round(s.stumpWidth * 100, 1);
    el('ps-sh').value = round(s.stumpHeight * 100, 1);
  };
  const showNear = () => {
    root.querySelectorAll('input[name=ps-near]').forEach(r => { r.checked = r.value === (s.nearRefMode || 'bowler'); });
    el('ps-near-custom').classList.toggle('hidden', s.nearRefMode !== 'custom');
    el('ps-nw').value = round(s.nearRefWidth * 100, 1);
  };

  el('ps-step').value = s.stepLength;
  show(); metresText(); showStumps(); showNear();

  el('ps-presets').addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    s.pitchLength = +b.dataset.m; show(); metresText();
  });
  el('ps-length').addEventListener('input', readLength);
  el('ps-step').addEventListener('input', () => {
    const v = parseFloat(el('ps-step').value);
    if (v > 0) s.stepLength = v;
    readLength();
  });
  el('ps-unit').addEventListener('change', () => { s.lengthUnit = unit(); show(); metresText(); });
  el('ps-stumps').addEventListener('change', () => {
    const p = STUMP_PRESETS.find(p => p.id === el('ps-stumps').value);
    if (p?.width) { s.stumpWidth = p.width; s.stumpHeight = p.height; }
    showStumps();
    if (p?.id === 'custom') el('ps-sw').focus();
  });
  for (const [id, key] of [['ps-sw', 'stumpWidth'], ['ps-sh', 'stumpHeight']]) {
    el(id).addEventListener('input', () => {
      const v = parseFloat(el(id).value);
      if (v > 0) s[key] = v / 100;
      el('ps-stumps').value = stumpPresetId(s);
    });
  }
  root.querySelectorAll('input[name=ps-near]').forEach(r => r.addEventListener('change', () => {
    s.nearRefMode = r.value;
    if (s.nearRefMode === 'custom' && !(s.nearRefDistance < s.pitchLength)) s.nearRefDistance = s.pitchLength;
    show(); showNear();
  }));
  el('ps-nd').addEventListener('input', () => {
    const v = parseFloat(el('ps-nd').value);
    if (v > 0) s.nearRefDistance = round(toMetres(v, unit(), stepSettings()), 3);
  });
  el('ps-nw').addEventListener('input', () => { const v = parseFloat(el('ps-nw').value); if (v > 0) s.nearRefWidth = v / 100; });

  return new Promise(resolve => {
    el('ps-done').addEventListener('click', () => {
      const problems = validatePitch(s);
      el('ps-error').textContent = problems.join(' ');
      el('ps-error').classList.toggle('hidden', !problems.length);
      if (problems.length) return;
      root.classList.add('hidden');
      resolve(s);
    });
  });
}

export { describePitch };
