// Pitch and stump sizes: presets, units, and the near calibration marks.
// Everything the geometry uses is in metres; this module turns whatever the
// umpire measured (feet, yards, steps) into metres.

export const UNITS = {
  m:     { label: 'metres', short: 'm', toM: 1 },
  ft:    { label: 'feet', short: 'ft', toM: 0.3048 },
  yd:    { label: 'yards', short: 'yd', toM: 0.9144 },
  steps: { label: 'my steps', short: 'steps', toM: null }, // uses settings.stepLength
};

export const PITCH_PRESETS = [
  { id: 'full', label: '22 yd (full)', length: 20.12 },
  { id: 'yd20', label: '20 yd', length: 18.29 },
  { id: 'yd18', label: '18 yd', length: 16.46 },
  { id: 'yd16', label: '16 yd', length: 14.63 },
];

export const STUMP_PRESETS = [
  { id: 'standard', label: 'Standard (9 × 28 in)', width: 0.2286, height: 0.711 },
  { id: 'junior', label: 'Junior (8 × 27 in)', width: 0.2032, height: 0.686 },
  { id: 'custom', label: 'My own (bricks, crate, chalk…)', width: null, height: null },
];

/** Metres per unit; steps use the umpire's own step length. */
export function unitToMetres(unit, settings = {}) {
  const u = UNITS[unit] || UNITS.m;
  return u.toM ?? (settings.stepLength || 0.8);
}

export const toMetres = (value, unit, settings) => value * unitToMetres(unit, settings);
export const fromMetres = (metres, unit, settings) => metres / unitToMetres(unit, settings);

/** Which stump preset matches the current stump size (or 'custom'). */
export function stumpPresetId(settings) {
  const p = STUMP_PRESETS.find(p => p.width !== null &&
    Math.abs(p.width - settings.stumpWidth) < 1e-4 && Math.abs(p.height - settings.stumpHeight) < 1e-4);
  return p ? p.id : 'custom';
}

/**
 * The two "near" calibration marks: by default the bases of the bowler's
 * stumps (so they move with the pitch length), otherwise any two marks the
 * umpire measured (shoes, a crease line, bricks).
 */
export function nearMarks(settings) {
  if (settings.nearRefMode === 'custom') {
    return { distance: settings.nearRefDistance, width: settings.nearRefWidth };
  }
  return { distance: settings.pitchLength, width: settings.bowlerStumpWidth || settings.stumpWidth };
}

/** The numbers that the calibration depends on, to spot later changes. */
export function pitchSnapshot(settings) {
  const n = nearMarks(settings);
  return {
    pitchLength: settings.pitchLength, stumpWidth: settings.stumpWidth, stumpHeight: settings.stumpHeight,
    nearDistance: n.distance, nearWidth: n.width,
  };
}

/** True when the saved calibration was made with different measurements. */
export function pitchChanged(cal, settings) {
  if (!cal?.pitch) return false;
  const now = pitchSnapshot(settings);
  return Object.keys(now).some(k => Math.abs((cal.pitch[k] ?? now[k]) - now[k]) > 1e-4);
}

/** Basic checks; returns a list of problems (empty when fine). */
export function validatePitch(s) {
  const out = [];
  if (!(s.pitchLength >= 5 && s.pitchLength <= 30)) out.push('Pitch length should be between 5 and 30 m.');
  if (!(s.stumpWidth >= 0.05 && s.stumpWidth <= 1)) out.push('Stumps width should be between 5 cm and 1 m.');
  if (!(s.stumpHeight >= 0.2 && s.stumpHeight <= 1.5)) out.push('Stumps height should be between 20 cm and 1.5 m.');
  if (s.nearRefMode === 'custom') {
    if (!(s.nearRefDistance >= 2 && s.nearRefDistance <= 35)) out.push('Near marks should be 2–35 m from the batter\'s stumps.');
    if (!(s.nearRefWidth >= 0.05 && s.nearRefWidth <= 5)) out.push('The gap between the near marks should be 5 cm to 5 m.');
  }
  return out;
}

/** Short human description, e.g. "18.3 m pitch · 23 × 71 cm stumps". */
export function describePitch(s) {
  const cm = x => Math.round(x * 100);
  return `${s.pitchLength.toFixed(1)} m pitch · ${cm(s.stumpWidth)} × ${cm(s.stumpHeight)} cm stumps`;
}
