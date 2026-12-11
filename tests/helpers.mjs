import { lookAtCamera } from '../js/sim/synthCamera.js';
import { buildCamera, project } from '../js/geometry/camera.js';

export const L = 20.12, W = 0.2286, H = 0.711;

export function standardCamera({ eye = [0.1, 1.7, L + 1.2], width = 1280, height = 720, fovDeg = 60 } = {}) {
  const Ptrue = lookAtCamera({ eye, target: [0, 0.3, 0], width, height, fovDeg });
  const g = (x, z) => ({ world: [x, z], img: project(Ptrue, [x, 0, z]) });
  const v = (x, y, z) => ({ world: [x, y, z], img: project(Ptrue, [x, y, z]) });
  const P = buildCamera(
    [g(-W / 2, 0), g(W / 2, 0), g(-W / 2, L), g(W / 2, L)],
    [v(-W / 2, H, 0), v(W / 2, H, 0)],
  );
  return { P, Ptrue, width, height };
}
