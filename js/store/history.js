import { load, save } from './storage.js';

const MAX = 200;

export function getHistory() { return load('history', []); }

/** Add a decision; returns its id. */
export function addDecision(entry) {
  const list = getHistory();
  const id = Date.now();
  list.unshift({ id, at: new Date().toISOString(), ...entry });
  save('history', list.slice(0, MAX));
  return id;
}

/** Update a decision after a re-judge (shot offered changed, track edited). */
export function updateDecision(id, entry) {
  const list = getHistory();
  const i = list.findIndex(e => e.id === id);
  if (i >= 0) { list[i] = { ...list[i], ...entry, edited: true }; save('history', list); }
}

export function clearHistory() { save('history', []); }
