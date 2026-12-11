// Calibration = the umpire's taps on a frozen frame, stored normalised (0..1)
// so they survive changes of processing resolution.
import { load, save, remove } from './storage.js';
import { buildCamera } from '../geometry/camera.js';

export const CAL_POINTS = [
  { id: 'bBaseL', label: "Batter's stumps — BASE of the LEFT stump" },
  { id: 'bBaseR', label: "Batter's stumps — BASE of the RIGHT stump" },
  { id: 'bTopL', label: "Batter's stumps — TOP of the LEFT stump" },
  { id: 'bTopR', label: "Batter's stumps — TOP of the RIGHT stump" },
  { id: 'nearL', label: "Near mark — LEFT (base of bowler's left stump)" },
  { id: 'nearR', label: "Near mark — RIGHT (base of bowler's right stump)" },
];

export function getCalibration() { return load('calibration', null); }
export function saveCalibration(cal) { save('calibration', { ...cal, savedAt: Date.now() }); }
export function clearCalibration() { remove('calibration'); }

/**
 * Build the projection matrix in the pixel frame of an image of size
 * (width x height) that shows the video region `crop` (normalised rect).
 */
export function cameraFromCalibration(cal, settings, width, height, crop = { x: 0, y: 0, w: 1, h: 1 }) {
  const px = ([u, v]) => [((u - crop.x) / crop.w) * width, ((v - crop.y) / crop.h) * height];
  const p = cal.points;
  const hw = settings.stumpWidth / 2, nw = settings.nearRefWidth / 2;
  return buildCamera(
    [
      { world: [-hw, 0], img: px(p.bBaseL) },
      { world: [hw, 0], img: px(p.bBaseR) },
      { world: [-nw, settings.nearRefDistance], img: px(p.nearL) },
      { world: [nw, settings.nearRefDistance], img: px(p.nearR) },
    ],
    [
      { world: [-hw, settings.stumpHeight, 0], img: px(p.bTopL) },
      { world: [hw, settings.stumpHeight, 0], img: px(p.bTopR) },
    ],
  );
}
