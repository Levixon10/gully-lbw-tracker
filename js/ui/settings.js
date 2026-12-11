// Settings form generated from a small schema.
import { $, registerScreen, toast } from './dom.js';
import { saveSettings } from '../store/settings.js';
import { DEFAULT_SETTINGS, BALLS, BALL_COLOURS } from '../config.js';
import { state, refreshStored } from '../state.js';

const opts = o => Object.entries(o).map(([v, d]) => [v, d.label]);

const FIELDS = [
  { key: 'batter', label: 'Batter', type: 'select', options: [['right', 'Right-handed'], ['left', 'Left-handed']] },
  { key: 'ball', label: 'Ball', type: 'select', options: opts(BALLS) },
  { key: 'ballColour', label: 'Ball colour', type: 'select', options: opts(BALL_COLOURS),
    hint: 'Picking the colour helps ignore shirts, shadows and birds.' },
  { key: 'pitchLength', label: 'Pitch length (stump to stump, m)', type: 'number', step: 0.1, min: 8, max: 25,
    hint: '22 yards = 20.12 m. Gully pitches are often shorter — pace it out (1 big step ≈ 0.9 m).' },
  { key: 'stumpWidth', label: 'Stumps width (outside to outside, m)', type: 'number', step: 0.005, min: 0.1, max: 0.6,
    hint: 'Standard 0.2286 m (9 in). Measure your own stumps, bricks or crate.' },
  { key: 'stumpHeight', label: 'Stumps height (m)', type: 'number', step: 0.01, min: 0.3, max: 1.2,
    hint: 'Standard 0.711 m (28 in).' },
  { key: 'nearRefDistance', label: 'Near marks: distance from batter\'s stumps (m)', type: 'number', step: 0.1, min: 3, max: 30,
    hint: 'Normally the bowler\'s stumps (same as pitch length).' },
  { key: 'nearRefWidth', label: 'Near marks: gap between them (m)', type: 'number', step: 0.01, min: 0.1, max: 3,
    hint: 'Normally the bowler\'s stumps width. Two shoes 1 m apart work too.' },
  { key: 'offSideOnLeft', label: 'Right-hander\'s off side is on the LEFT of my screen', type: 'checkbox',
    hint: 'True when filming from behind the bowler. Untick if your camera view is mirrored.' },
  { key: 'umpiresCallOut', label: 'Gully rule: umpire\'s call is OUT', type: 'checkbox',
    hint: 'Off = benefit of the doubt goes to the batter (default).' },
  { key: 'ignoreLegSidePitching', label: 'Gully rule: allow LBW pitching outside leg', type: 'checkbox' },
  { key: 'speak', label: 'Announce the decision out loud', type: 'checkbox' },
  { key: 'bufferSeconds', label: 'Seconds of video kept', type: 'number', step: 0.5, min: 1.5, max: 6 },
  { key: 'memoryMB', label: 'Memory for video (MB)', type: 'number', step: 10, min: 40, max: 400,
    hint: 'Lower this if the app crashes on an older phone. Higher keeps more detail.' },
  { key: 'diffThreshold', label: 'Motion sensitivity (lower = more sensitive)', type: 'number', step: 1, min: 6, max: 60 },
  { key: 'monteCarloSamples', label: 'Confidence simulations', type: 'number', step: 50, min: 100, max: 2000 },
];

function build() {
  const form = $('#settings-form');
  form.innerHTML = '';
  const s = state.settings;
  for (const f of FIELDS) {
    const wrap = document.createElement('div');
    wrap.className = 'field';
    const id = `set-${f.key}`;
    const label = document.createElement('label');
    label.htmlFor = id; label.textContent = f.label;
    let input;
    if (f.type === 'select') {
      input = document.createElement('select');
      for (const [v, text] of f.options) input.append(new Option(text, v, false, s[f.key] === v));
    } else {
      input = document.createElement('input');
      input.type = f.type;
      if (f.type === 'checkbox') input.checked = !!s[f.key];
      else { input.value = s[f.key] ?? DEFAULT_SETTINGS[f.key] ?? ''; Object.assign(input, { step: f.step, min: f.min, max: f.max }); }
    }
    input.id = id; input.name = f.key;
    wrap.append(label, input);
    if (f.hint) { const h = document.createElement('div'); h.className = 'hint'; h.textContent = f.hint; wrap.append(h); }
    form.append(wrap);
  }
  const row = document.createElement('div');
  row.className = 'row';
  row.innerHTML = '<button type="submit" class="pill primary">Save</button><button type="button" id="set-reset" class="pill ghost">Reset to defaults</button>';
  form.append(row);
  $('#set-reset').addEventListener('click', () => { saveSettings({}); refreshStored(); build(); toast('Defaults restored'); });
}

export function initSettings() {
  $('#settings-form').addEventListener('submit', e => {
    e.preventDefault();
    const next = { ...state.settings };
    for (const f of FIELDS) {
      const el = $(`#set-${f.key}`);
      if (f.type === 'checkbox') next[f.key] = el.checked;
      else if (f.type === 'number') { const v = parseFloat(el.value); if (Number.isFinite(v)) next[f.key] = v; }
      else next[f.key] = el.value;
    }
    saveSettings(next); refreshStored();
    toast('Settings saved. Recalibrate if you changed any measurements.');
  });
  registerScreen('settings', { enter: build });
}
