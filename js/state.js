// Shared app state (one module instance per page).
import { getSettings } from './store/settings.js';
import { getCalibration } from './store/calibration.js';

export const state = {
  settings: getSettings(),
  cal: getCalibration(),
  // the delivery being judged
  session: null, // { frames, P, crop, track, shifts, result, shotOffered, overrides, demo }
};

export function refreshStored() {
  state.settings = getSettings();
  state.cal = getCalibration();
}
