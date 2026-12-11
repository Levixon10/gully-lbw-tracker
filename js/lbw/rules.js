// LBW decision rules (modelled on the ICC DRS ball-tracking protocol, with a
// couple of optional gully-cricket tweaks).

export const PITCHING = { IN_LINE: 'in-line', OUTSIDE_OFF: 'outside-off', OUTSIDE_LEG: 'outside-leg', FULL_TOSS: 'full-toss' };
export const IMPACT = { IN_LINE: 'in-line', UMPIRES_CALL: 'umpires-call', OUTSIDE_OFF: 'outside-off', OUTSIDE_LEG: 'outside-leg' };
export const WICKETS = { HITTING: 'hitting', UMPIRES_CALL: 'umpires-call', MISSING: 'missing' };

/**
 * +1 if positive world x is the batter's off side, otherwise -1.
 * offSideOnLeft describes a right-hander seen from the bowler's end.
 */
export function offSign({ batter = 'right', offSideOnLeft = true }) {
  const rightHanderOffIsNegative = offSideOnLeft;
  const negative = batter === 'right' ? rightHanderOffIsNegative : !rightHanderOffIsNegative;
  return negative ? -1 : 1;
}

export function classifyPitching(bounceX, s, R) {
  if (bounceX === null || bounceX === undefined) return PITCHING.FULL_TOSS;
  const half = s.stumpWidth / 2;
  const xo = bounceX * offSign(s);              // positive = towards off side
  if (xo < -(half + R)) return PITCHING.OUTSIDE_LEG;
  if (xo > half + R) return PITCHING.OUTSIDE_OFF;
  return PITCHING.IN_LINE;
}

export function classifyImpact(impactX, s) {
  const half = s.stumpWidth / 2;
  const xo = impactX * offSign(s);
  if (Math.abs(xo) <= half) return IMPACT.IN_LINE;           // >= half the ball in line
  if (Math.abs(xo) <= half + (s.R ?? 0.035)) return IMPACT.UMPIRES_CALL;
  return xo > 0 ? IMPACT.OUTSIDE_OFF : IMPACT.OUTSIDE_LEG;
}

/** Distance from the ball centre to the stumps rectangle (0 when inside). */
export function distanceToStumps([x, y], s) {
  const half = s.stumpWidth / 2;
  const dx = Math.max(0, Math.abs(x) - half);
  const dy = Math.max(0, y - s.stumpHeight, -y);
  return Math.hypot(dx, dy);
}

export function classifyWickets(atStumps, s, R) {
  if (!atStumps) return WICKETS.MISSING;
  const [x, y] = atStumps;
  if (Math.abs(x) <= s.stumpWidth / 2 && y >= 0 && y <= s.stumpHeight) return WICKETS.HITTING;
  if (distanceToStumps(atStumps, s) <= R) return WICKETS.UMPIRES_CALL;
  return WICKETS.MISSING;
}

/**
 * @param {object} g geometry: { bounceX|null, impactX, atStumps:[x,y]|null }
 * @param {object} s settings incl. stumpWidth, stumpHeight, batter, offSideOnLeft,
 *                   umpiresCallOut, ignoreLegSidePitching
 * @param {number} R ball radius
 * @param {boolean} shotOffered did the batter play a shot?
 */
export function decide(g, s, R, shotOffered = true) {
  const sR = { ...s, R };
  const pitching = classifyPitching(g.bounceX, s, R);
  const impact = classifyImpact(g.impactX, sR);
  const wickets = classifyWickets(g.atStumps, s, R);
  const base = { pitching, impact, wickets, umpiresCall: false };

  if (pitching === PITCHING.OUTSIDE_LEG && !s.ignoreLegSidePitching) {
    return { ...base, verdict: 'NOT OUT', reason: 'Pitched outside leg stump' };
  }
  if (impact === IMPACT.OUTSIDE_LEG) {
    return { ...base, verdict: 'NOT OUT', reason: 'Impact outside leg stump' };
  }
  if (impact === IMPACT.OUTSIDE_OFF && shotOffered) {
    return { ...base, verdict: 'NOT OUT', reason: 'Impact outside off while playing a shot' };
  }
  if (wickets === WICKETS.MISSING) {
    return { ...base, verdict: 'NOT OUT', reason: 'Ball missing the stumps' };
  }
  const uc = wickets === WICKETS.UMPIRES_CALL || (impact === IMPACT.UMPIRES_CALL && shotOffered);
  if (uc) {
    const what = wickets === WICKETS.UMPIRES_CALL ? 'clipping the stumps' : 'impact marginal';
    return {
      ...base, umpiresCall: true,
      verdict: s.umpiresCallOut ? 'OUT' : 'NOT OUT',
      reason: `Umpire's call (${what})${s.umpiresCallOut ? ' — gully rule: given out' : ' — benefit to batter'}`,
    };
  }
  return { ...base, verdict: 'OUT', reason: 'Pitching, impact and wickets all good' };
}
