// Rolling buffer of the last few seconds of video, cropped to the pitch
// corridor so that we can keep the far end at (near) full resolution without
// running out of memory on a phone.

const THUMB_W = 160;

export class FrameBuffer {
  /**
   * @param {object} o
   * @param {number} o.seconds     how much video to keep
   * @param {{x,y,w,h}} o.crop     normalised crop rectangle of the video
   * @param {number} o.budgetMB    memory budget for the RGBA frames
   */
  constructor({ seconds = 3, crop = { x: 0, y: 0, w: 1, h: 1 }, budgetMB = 150 } = {}) {
    this.seconds = seconds;
    this.crop = crop;
    this.budgetMB = budgetMB;
    this.frames = [];
    this.running = false;
    this.fps = 0;
    this._handle = 0;
  }

  /** Output size for a given video size, honouring the memory budget. */
  outputSize(videoW, videoH, fps) {
    const cw = this.crop.w * videoW, ch = this.crop.h * videoH;
    const maxFrames = Math.ceil(this.seconds * Math.max(30, fps || 30));
    const pixelBudget = (this.budgetMB * 1024 * 1024) / 4 / maxFrames;
    const scale = Math.min(1, Math.sqrt(pixelBudget / (cw * ch)));
    return { w: Math.max(32, Math.round(cw * scale)), h: Math.max(32, Math.round(ch * scale)), scale };
  }

  start(video, fpsHint = 30) {
    this.stop();
    this.video = video;
    this.frames = [];
    const { w, h } = this.outputSize(video.videoWidth, video.videoHeight, fpsHint);
    this.size = { w, h };
    this.canvas = new OffscreenCanvas(w, h);
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    const tw = THUMB_W, th = Math.round(THUMB_W * video.videoHeight / video.videoWidth);
    this.thumbCanvas = new OffscreenCanvas(tw, th);
    this.thumbCtx = this.thumbCanvas.getContext('2d', { willReadFrequently: true });
    this.running = true;
    this._lastT = null;
    const useRvfc = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
    const tick = (now, meta) => {
      if (!this.running) return;
      const t = meta?.mediaTime ?? now / 1000;
      if (this._lastT === null || t > this._lastT) this.grab(t);
      this._lastT = t;
      this._handle = useRvfc ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
    };
    this._handle = useRvfc ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
    this._useRvfc = useRvfc;
  }

  grab(t) {
    const v = this.video, c = this.crop;
    const sx = c.x * v.videoWidth, sy = c.y * v.videoHeight, sw = c.w * v.videoWidth, sh = c.h * v.videoHeight;
    this.ctx.drawImage(v, sx, sy, sw, sh, 0, 0, this.size.w, this.size.h);
    const image = this.ctx.getImageData(0, 0, this.size.w, this.size.h);
    this.thumbCtx.drawImage(v, 0, 0, this.thumbCanvas.width, this.thumbCanvas.height);
    const td = this.thumbCtx.getImageData(0, 0, this.thumbCanvas.width, this.thumbCanvas.height);
    const thumb = new Uint8Array(td.width * td.height);
    for (let i = 0, j = 0; j < thumb.length; i += 4, j++) thumb[j] = (td.data[i] * 77 + td.data[i + 1] * 150 + td.data[i + 2] * 29) >> 8;
    this.frames.push({ t, image, thumb, thumbW: td.width, thumbH: td.height });
    while (this.frames.length && t - this.frames[0].t > this.seconds) this.frames.shift();
    if (this.frames.length > 10) {
      const n = this.frames.length;
      this.fps = (n - 1) / (this.frames[n - 1].t - this.frames[0].t || 1);
    }
  }

  stop() {
    this.running = false;
    if (this.video && this._handle) {
      if (this._useRvfc) this.video.cancelVideoFrameCallback?.(this._handle);
      else cancelAnimationFrame(this._handle);
    }
    this._handle = 0;
  }

  /** Freeze: hand over the frames collected so far and start afresh. */
  take() {
    const frames = this.frames;
    this.frames = [];
    return frames;
  }
}

/** Normalised bounding box of an image polygon, padded and clamped to [0,1]. */
export function cropFromPolygon(poly, videoW, videoH, pad = 0.04) {
  const xs = poly.map(p => p[0] / videoW), ys = poly.map(p => p[1] / videoH);
  const x0 = Math.max(0, Math.min(...xs) - pad), x1 = Math.min(1, Math.max(...xs) + pad);
  const y0 = Math.max(0, Math.min(...ys) - pad), y1 = Math.min(1, Math.max(...ys) + pad);
  return { x: x0, y: y0, w: Math.max(0.05, x1 - x0), h: Math.max(0.05, y1 - y0) };
}
