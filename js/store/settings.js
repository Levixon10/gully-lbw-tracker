import { DEFAULT_SETTINGS } from '../config.js';
import { load, save } from './storage.js';

export function getSettings() {
  return migrate({ ...DEFAULT_SETTINGS, ...load('settings', {}) }, load('settings', {}));
}

/**
 * Older versions kept the near marks as two fixed numbers that did not follow
 * the pitch length. Keep them only if someone really set other marks.
 */
export function migrate(s, stored = {}) {
  if (stored.nearRefMode === undefined && stored.nearRefDistance !== undefined) {
    const same = Math.abs(stored.nearRefDistance - DEFAULT_SETTINGS.nearRefDistance) < 1e-6 &&
      Math.abs((stored.nearRefWidth ?? DEFAULT_SETTINGS.nearRefWidth) - DEFAULT_SETTINGS.nearRefWidth) < 1e-6;
    s.nearRefMode = same ? 'bowler' : 'custom';
  }
  return s;
}

export function saveSettings(s) {
  save('settings', s);
  return getSettings();
}
