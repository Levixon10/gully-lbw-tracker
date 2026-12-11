// Decisions list.
import { $, registerScreen, toast } from './dom.js';
import { getHistory, clearHistory } from '../store/history.js';

const LABEL = {
  'in-line': 'in line', 'outside-off': 'outside off', 'outside-leg': 'outside leg', 'full-toss': 'full toss',
  'umpires-call': "umpire's call", hitting: 'hitting', missing: 'missing',
};

function render() {
  const ul = $('#hist-list');
  ul.textContent = '';
  const list = getHistory();
  if (!list.length) {
    const li = document.createElement('li');
    li.textContent = 'No decisions yet. Appeals you judge will appear here.';
    ul.append(li);
    return;
  }
  for (const e of list) {
    const li = document.createElement('li');
    const tag = document.createElement('span');
    tag.className = `tag ${e.verdict === 'OUT' ? 'out' : 'notout'}`;
    tag.textContent = e.verdict;
    const body = document.createElement('div');
    const when = new Date(e.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
    const conf = e.confidence !== undefined ? ` · ${Math.round(e.confidence * 100)}%` : '';
    const checks = e.pitching ? ` · pitched ${LABEL[e.pitching]}, impact ${LABEL[e.impact]}, ${LABEL[e.wickets]}` : '';
    body.innerHTML = '<b></b><div class="muted small"></div>';
    body.querySelector('b').textContent = `${when}${conf}${e.demo ? ' · demo' : ''}${e.edited ? ' · edited' : ''}`;
    body.querySelector('div').textContent = `${e.reason || ''}${checks}`;
    li.append(tag, body);
    ul.append(li);
  }
}

export function initHistory() {
  $('#hist-clear').addEventListener('click', () => {
    if (!getHistory().length) return;
    clearHistory(); render(); toast('Cleared');
  });
  registerScreen('history', { enter: render });
}
