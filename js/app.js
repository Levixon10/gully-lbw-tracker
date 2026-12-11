// App entry point: wire up screens, home status and the service worker.
import { $, registerScreen, wireNavigation, go } from './ui/dom.js';
import { initCalibrate } from './ui/calibrate.js';
import { initLive } from './ui/live.js';
import { initJudge } from './ui/judge.js';
import { initResult } from './ui/result.js';
import { initReview } from './ui/review.js';
import { initSettings } from './ui/settings.js';
import { initHistory } from './ui/history.js';
import { initHelp } from './ui/help.js';
import { initDemo } from './ui/demo.js';
import { stopCamera } from './capture/camera.js';
import { allowSleep } from './capture/wakeLock.js';
import { state, refreshStored } from './state.js';

function homeStatus() {
  refreshStored();
  const el = $('#home-status');
  const s = state.settings, c = state.cal;
  const pitch = `${s.pitchLength.toFixed(2)} m pitch · ${s.batter}-handed batter · ${s.ball} ball`;
  el.textContent = c
    ? `✅ Calibrated ${new Date(c.savedAt).toLocaleDateString()} · ${pitch}`
    : `⚠️ Not calibrated yet — do that first at the ground. · ${pitch}`;
}

wireNavigation();
registerScreen('home', { enter: () => { stopCamera(); allowSleep(); homeStatus(); } });
initCalibrate();
initLive();
initJudge();
initResult();
initReview();
initSettings();
initHistory();
initHelp();
initDemo();
homeStatus();

// Android back button / browser back: return to home rather than leaving.
history.replaceState({ screen: 'home' }, '');
addEventListener('popstate', () => go('home'));

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
