// Promise wrapper around the tracking worker.

let worker = null;
let nextId = 1;

function getWorker() {
  if (!worker) worker = new Worker(new URL('./track.worker.js', import.meta.url), { type: 'module' });
  return worker;
}

/**
 * @param {Array<{t, image:ImageData, thumb, thumbW, thumbH}>} frames
 * @returns {Promise<{track, shifts, roi, frames}>} frames are handed back as ImageData
 */
export function runTracking({ frames, P, settings, calThumb, crop }, onProgress) {
  const w = getWorker();
  const id = nextId++;
  const payload = frames.map(f => ({
    t: f.t, data: f.image.data.buffer, width: f.image.width, height: f.image.height,
    thumb: f.thumb, thumbW: f.thumbW, thumbH: f.thumbH,
  }));
  return new Promise((resolve, reject) => {
    const onMsg = e => {
      const m = e.data;
      if (m.id !== id) return;
      if (m.type === 'progress') { onProgress?.(m.value, m.step); return; }
      w.removeEventListener('message', onMsg);
      // Rebuild ImageData from the buffers the worker transferred back.
      const back = payload.map((p, i) => ({
        t: p.t, thumb: p.thumb, thumbW: p.thumbW, thumbH: p.thumbH,
        image: new ImageData(new Uint8ClampedArray(m.buffers[i]), p.width, p.height),
      }));
      if (m.type === 'error') { const err = new Error(m.message); err.frames = back; reject(err); return; }
      resolve({ ...m, frames: back });
    };
    w.addEventListener('message', onMsg);
    w.postMessage({ id, frames: payload, P, settings, calThumb, crop }, payload.map(p => p.data));
  });
}
