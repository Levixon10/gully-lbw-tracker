// Frames in, ball track out.
import { toGray } from './pixels.js';
import { detectCandidates } from './detect.js';
import { linkTrack } from './tracker.js';

/**
 * @param {Array<{t:number, image:{data,width,height}}>} frames
 * @param {object} opts passed to detectCandidates (inRoi, colour, threshold...)
 * @param {(done:number,total:number)=>void} [onProgress]
 * @returns {{track:Array<{t,x,y,r,frame}>, candidates:Array<{t,cands}>}}
 */
export function trackBall(frames, opts = {}, onProgress) {
  const grays = frames.map(f => toGray(f.image));
  const perFrame = frames.map(f => ({ t: f.t, cands: [] }));
  for (let i = 1; i < frames.length - 1; i++) {
    perFrame[i].cands = detectCandidates(grays[i - 1], grays[i], grays[i + 1], frames[i].image, opts);
    onProgress?.(i, frames.length - 2);
  }
  const track = linkTrack(perFrame, opts.link);
  return { track, candidates: perFrame };
}
