// Rear camera access tuned for ball tracking: high frame rate first, then
// resolution. Shared by calibration and live screens.

let stream = null;

export async function startCamera(video, { fps = 60, width = 1920, height = 1080 } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera not available. Open the app over https:// (or localhost) in Chrome/Safari.');
  }
  if (!stream || !stream.active) {
    const tries = [
      { facingMode: { ideal: 'environment' }, frameRate: { ideal: fps, min: 30 }, width: { ideal: width }, height: { ideal: height } },
      { facingMode: { ideal: 'environment' }, frameRate: { ideal: 30 }, width: { ideal: 1280 }, height: { ideal: 720 } },
      { facingMode: 'environment' },
      true,
    ];
    let lastErr;
    for (const constraints of tries) {
      try { stream = await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false }); break; }
      catch (e) { lastErr = e; }
    }
    if (!stream) throw lastErr;
  }
  video.srcObject = stream;
  await video.play().catch(() => {});
  if (!video.videoWidth) await new Promise(r => video.addEventListener('loadedmetadata', r, { once: true }));
  return describe();
}

export function describe() {
  const track = stream?.getVideoTracks()[0];
  const s = track?.getSettings?.() || {};
  const caps = track?.getCapabilities?.() || {};
  return { width: s.width, height: s.height, fps: s.frameRate, zoom: s.zoom, zoomRange: caps.zoom || null, track };
}

/** Optical/digital zoom if the browser exposes it (Chrome on Android). */
export async function setZoom(z) {
  const track = stream?.getVideoTracks()[0];
  if (!track?.getCapabilities?.().zoom) return false;
  await track.applyConstraints({ advanced: [{ zoom: z }] });
  return true;
}

export function stopCamera() {
  stream?.getTracks().forEach(t => t.stop());
  stream = null;
}
