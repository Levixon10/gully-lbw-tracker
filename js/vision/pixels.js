// Pixel helpers working on ImageData-like objects {data, width, height}.

/** RGBA -> Uint8 grey (luma). */
export function toGray({ data, width, height }) {
  const g = new Uint8Array(width * height);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) {
    g[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
  }
  return g;
}

/** RGB (0-255) -> [h 0-360, s 0-1, v 0-1]. */
export function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, max ? d / max : 0, max];
}

const inHue = (h, [a, b]) => (a <= b ? h >= a && h <= b : h >= a || h <= b);

/** 0..1 score of how well an RGB colour matches a ball colour preset. */
export function colourScore(preset, r, g, b) {
  if (!preset || !(preset.hue || preset.minVal)) return 1;
  const [h, s, v] = rgbToHsv(r, g, b);
  if (preset.minVal) {
    // white ball: bright and unsaturated
    return v >= preset.minVal && s <= (preset.maxSat ?? 0.3) ? 1 : Math.max(0, v - 0.4) * (1 - s);
  }
  if (s < (preset.minSat ?? 0.3) || v < 0.2) return 0.1;
  return inHue(h, preset.hue) ? 1 : 0.15;
}

/** Box-filter downscale of RGBA ImageData by an integer factor. */
export function downscale({ data, width, height }, factor) {
  if (factor <= 1) return { data, width, height };
  const w = Math.floor(width / factor), h = Math.floor(height / factor);
  const out = new Uint8ClampedArray(w * h * 4);
  const n = factor * factor;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < factor; dy++) {
        let i = ((y * factor + dy) * width + x * factor) * 4;
        for (let dx = 0; dx < factor; dx++, i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; }
      }
      const o = (y * w + x) * 4;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255;
    }
  }
  return { data: out, width: w, height: h };
}
