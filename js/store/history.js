import { load, save } from './storage.js';

const MAX = 200;

export function getHistory() { return load('history', []); }

export function addDecision(entry) {
  const list = getHistory();
  list.unshift({ id: Date.now(), at: new Date().toISOString(), ...entry });
  save('history', list.slice(0, MAX));
}

export function clearHistory() { save('history', []); }
