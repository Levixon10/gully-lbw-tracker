import { DEFAULT_SETTINGS } from '../config.js';
import { load, save } from './storage.js';

export function getSettings() {
  return { ...DEFAULT_SETTINGS, ...load('settings', {}) };
}

export function saveSettings(s) {
  save('settings', s);
  return getSettings();
}
