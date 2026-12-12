// Offline cache for the whole app (bump CACHE when shipping changes).
const CACHE = 'gully-lbw-v3';
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/app.css', './icons/icon.svg',
  './js/app.js',
  './js/capture/camera.js',
  './js/capture/frameBuffer.js',
  './js/capture/stabilize.js',
  './js/capture/wakeLock.js',
  './js/config.js',
  './js/geometry/camera.js',
  './js/lbw/confidence.js',
  './js/lbw/geometry.js',
  './js/lbw/rules.js',
  './js/math/homography.js',
  './js/math/linalg.js',
  './js/math/lm.js',
  './js/math/polyfit.js',
  './js/math/vec.js',
  './js/physics/fit3d.js',
  './js/physics/segment.js',
  './js/physics/trajectory.js',
  './js/pipeline/analyse.js',
  './js/sim/delivery.js',
  './js/sim/render.js',
  './js/sim/synthCamera.js',
  './js/state.js',
  './js/store/calibration.js',
  './js/store/codec.js',
  './js/store/history.js',
  './js/store/pitch.js',
  './js/store/settings.js',
  './js/store/storage.js',
  './js/ui/calibrate.js',
  './js/ui/pitchSize.js',
  './js/ui/demo-scenarios.js',
  './js/ui/demo.js',
  './js/ui/dom.js',
  './js/ui/draw.js',
  './js/ui/help.js',
  './js/ui/history.js',
  './js/ui/judge.js',
  './js/ui/live.js',
  './js/ui/result.js',
  './js/ui/review.js',
  './js/ui/settings.js',
  './js/ui/share.js',
  './js/ui/speak.js',
  './js/vision/blobs.js',
  './js/vision/detect.js',
  './js/vision/pixels.js',
  './js/vision/roi.js',
  './js/vision/trackBall.js',
  './js/vision/tracker.js',
  './js/worker/client.js',
  './js/worker/track.worker.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Network first (so updates arrive), falling back to the cache at the ground.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok && new URL(e.request.url).origin === location.origin) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
