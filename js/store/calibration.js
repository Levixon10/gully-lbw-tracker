// Calibration = the umpire's taps on a frozen frame, stored normalised (0..1)
// so they survive changes of processing resolution.
import { load, save, remove } from './storage.js';
import { buildCamera } from '../geometry/camera.js';
import { nearMarks } from './pitch.js';

export const CAL_POINTS = [
  { id: 'bBaseL', label: "Batter's stumps — BASE of the LEFT stump" },
  { id: 'bBaseR', label: "Batter's stumps — BASE of the RIGHT stump" },
  { id: 'bTopL', label: "Batter's stumps — TOP of the LEFT stump" },
  { id: 'bTopR', label: "Batter's stumps — TOP of the RIGHT stump" },
  { id: 'nearL', label: "Near mark — LEFT (base of bowler's left stump)" },
  { id: 'nearR', label: "Near mark — RIGHT (base of bowler's right stump)" },
];

/** Step text for a calibration point, worded for the chosen near marks. */
export function calPointLabel(point, settings) {
  if (settings.nearRefMode !== 'custom') return point.label;
  if (point.id === 'nearL') return 'Near mark — LEFT (the left one of your two measured marks)';
  if (point.id === 'nearR') return 'Near mark — RIGHT (the right one of your two measured marks)';
  return point.label;
}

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
  const near = nearMarks(settings);
  const hw = settings.stumpWidth / 2, nw = near.width / 2;
  return buildCamera(
    [
      { world: [-hw, 0], img: px(p.bBaseL) },
      { world: [hw, 0], img: px(p.bBaseR) },
      { world: [-nw, near.distance], img: px(p.nearL) },
      { world: [nw, near.distance], img: px(p.nearR) },
    ],
    [
      { world: [-hw, settings.stumpHeight, 0], img: px(p.bTopL) },
      { world: [hw, settings.stumpHeight, 0], img: px(p.bTopR) },
    ],
  );
}
