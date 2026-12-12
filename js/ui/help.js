// "How it works" page.
import { $, registerScreen } from './dom.js';

const HTML = `
<h3>Setting up (once per ground)</h3>
<ol>
  <li>Stand <b>behind the bowler's stumps</b>, like a TV camera. Hold the phone in landscape, both hands, elbows tucked in — or wedge it on a bag or tripod.</li>
  <li>Tap <b>Calibrate stumps</b>. First enter this pitch's size (📏): the length stump to stump in metres, feet, yards or your own steps, and how wide and tall your stumps are (bricks, a crate or chalk lines are fine — just measure them). Gully pitches are rarely 22 yards, and the decision depends on these numbers.</li>
  <li>Aim so both sets of stumps are in view and <b>Freeze</b>. Then tap the six points it asks for. <b>Pinch</b> (or use <b>+ / −</b>, or the mouse wheel) to zoom in on the stumps, move around with two fingers, and drag any dot to fine-tune it. The magnifier shows exactly where your finger is.</li>
  <li>The bowler's-end marks are normally the bases of the bowler's stumps. If those are hidden or there are none, put two shoes or bricks across the pitch, measure how far they are from the batter's stumps and how far apart, and choose <i>Two other marks</i>.</li>
</ol>
<h3>Umpiring</h3>
<ol>
  <li>Tap <b>Start umpiring</b>. Keep the yellow lines on the stumps — the dot turns red if you drift.</li>
  <li>When the bowler appeals, tap <b>APPEAL!</b> within a couple of seconds. The app looks at the last few seconds of video.</li>
  <li>Read the verdict. Untick <b>Batter played a shot</b> if no shot was offered — it changes the rules for impact outside off.</li>
  <li>If the ball was not found properly, open <b>Review track</b>, step through the frames and tap the ball, mark the bounce and impact frames, then <b>Re-judge</b>.</li>
</ol>
<h3>How the decision is made</h3>
<p>The app finds the moving ball in each frame (frame differencing + ball colour + shape), links the detections into one track, and finds the
<b>bounce</b> and the <b>impact</b> on the pad from sudden changes in the ball's motion.</p>
<p>From your calibration it knows exactly where the camera is. It then fits a real 3D flight path — gravity, one bounce, the ball's pace — to the
track, and continues that path from the pad to the stumps.</p>
<p>The three checks follow the ICC DRS protocol:</p>
<ul>
  <li><b>Pitching</b> — outside leg stump is NOT OUT (optional gully rule to ignore this).</li>
  <li><b>Impact</b> — outside leg is NOT OUT; outside off is NOT OUT only if the batter played a shot.</li>
  <li><b>Wickets</b> — hitting the stumps is OUT; just clipping them (less than half the ball) is <b>umpire's call</b>.</li>
</ul>
<h3>Confidence score</h3>
<p>The app simulates hundreds of slightly different flight paths that fit the video almost as well, and counts how many give the same verdict.
That share is then pulled towards 50% if the tracking was poor: few frames, a rough fit, or a long way from pad to stumps.
<b>90%+</b> — clear. <b>70–90%</b> — fairly sure. <b>Below 70%</b> — treat as doubtful.</p>
<h3>Tips for good tracking</h3>
<ul>
  <li>Use a camera mode of <b>60 fps</b> if your phone offers it. Good light helps a lot.</li>
  <li>A bright ball (yellow tennis ball, white or pink) against the pitch tracks best — set the ball colour in Settings.</li>
  <li>Use the zoom so the far stumps are big, but keep the bowler's end in view too (for calibration).</li>
  <li>Try the <b>demo</b> to see what a good track looks like.</li>
</ul>
<p class="muted">This is a fun aid for friendly matches. Single-phone tracking cannot match broadcast systems that use six or more synchronised high-speed cameras.</p>
`;

export function initHelp() {
  registerScreen('help', { enter() { $('#help-body').innerHTML = HTML; } });
}
