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
  // Compare against frames `gap` away: a far-away ball moves only a few pixels
  // per frame, and neighbouring frames would overlap it, leaving a crescent.
  const gap = opts.gap ?? 2;
  for (let i = 0; i < frames.length; i++) {
    const a = Math.max(0, i - gap), b = Math.min(frames.length - 1, i + gap);
    if (a === i || b === i) continue;
    perFrame[i].cands = detectCandidates(grays[a], grays[i], grays[b], frames[i].image, opts);
    onProgress?.(i, frames.length);
  }
  const track = linkTrack(perFrame, opts.link);
  return { track, candidates: perFrame };
}
