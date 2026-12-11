// Share the decision as an image (WhatsApp group, etc.).
import { $, toast } from './dom.js';
import { state } from '../state.js';

const LABEL = {
  'in-line': 'In line', 'outside-off': 'Outside off', 'outside-leg': 'Outside leg', 'full-toss': 'Full toss',
  'umpires-call': "Umpire's call", hitting: 'Hitting', missing: 'Missing',
};

export function decisionCard() {
  const r = state.session.result;
  const W = 900, H = 520;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, W, H);
  const out = r.verdict === 'OUT';
  ctx.fillStyle = out ? '#ef4444' : '#22c55e';
  ctx.fillRect(24, 24, W - 48, 96);
  ctx.fillStyle = out ? '#fff' : '#04220f';
  ctx.font = '900 64px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(r.verdict, W / 2, 74);
  ctx.fillStyle = '#e8eefc'; ctx.font = '600 22px system-ui';
  ctx.fillText(`${Math.round(r.confidence * 100)}% confidence · ${r.decision.reason}`, W / 2, 150);
  ctx.textAlign = 'left'; ctx.font = '20px system-ui';
  ['pitching', 'impact', 'wickets'].forEach((k, i) => {
    ctx.fillStyle = '#93a1bd'; ctx.fillText(k[0].toUpperCase() + k.slice(1), 40, 210 + i * 56);
    ctx.fillStyle = '#e8eefc'; ctx.font = '700 26px system-ui';
    ctx.fillText(LABEL[r.decision[k]] || r.decision[k], 40, 236 + i * 56);
    ctx.font = '20px system-ui';
  });
  ctx.drawImage($('#res-stumps'), 300, 180, 330, 275);
  ctx.drawImage($('#res-pitch'), 660, 180, 150, 315);
  ctx.fillStyle = '#93a1bd'; ctx.font = '16px system-ui';
  ctx.fillText(`Gully LBW Tracker · ${new Date().toLocaleString()}`, 40, H - 24);
  return c;
}

export async function shareDecision() {
  if (!state.session?.result?.ok) { toast('No decision to share'); return; }
  const blob = await new Promise(r => decisionCard().toBlob(r, 'image/png'));
  const file = new File([blob], 'lbw-decision.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'LBW decision' }); return; } catch { /* cancelled */ return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
