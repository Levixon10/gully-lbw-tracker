// Connected-component labelling of a binary mask (4-connectivity).

/**
 * @param {Uint8Array} mask 0/1 per pixel
 * @returns {Array<{cx,cy,area,minX,minY,maxX,maxY,r,fill,aspect,pixels:number[]}>}
 */
export function findBlobs(mask, width, height, { minArea = 2, maxArea = 5000, keepPixels = true } = {}) {
  const label = new Int32Array(width * height);
  const blobs = [];
  const stack = [];
  let next = 1;
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || label[start]) continue;
    const id = next++;
    label[start] = id;
    stack.push(start);
    let area = 0, sx = 0, sy = 0, minX = width, minY = height, maxX = 0, maxY = 0;
    const pixels = [];
    while (stack.length) {
      const p = stack.pop();
      const x = p % width, y = (p - x) / width;
      area++; sx += x; sy += y;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (keepPixels && area <= maxArea) pixels.push(p);
      if (x > 0 && mask[p - 1] && !label[p - 1]) { label[p - 1] = id; stack.push(p - 1); }
      if (x < width - 1 && mask[p + 1] && !label[p + 1]) { label[p + 1] = id; stack.push(p + 1); }
      if (y > 0 && mask[p - width] && !label[p - width]) { label[p - width] = id; stack.push(p - width); }
      if (y < height - 1 && mask[p + width] && !label[p + width]) { label[p + width] = id; stack.push(p + width); }
    }
    if (area < minArea || area > maxArea) continue;
    const bw = maxX - minX + 1, bh = maxY - minY + 1;
    const r = Math.sqrt(area / Math.PI);
    blobs.push({
      // pixel centres are at +0.5
      cx: sx / area + 0.5, cy: sy / area + 0.5, area, minX, minY, maxX, maxY, r,
      fill: area / (bw * bh),                       // ~0.785 for a disc
      aspect: Math.max(bw, bh) / Math.min(bw, bh),  // 1 for a disc
      pixels,
    });
  }
  return blobs;
}
