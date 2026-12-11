import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, offSign, classifyPitching, classifyImpact, classifyWickets, PITCHING, IMPACT, WICKETS } from '../js/lbw/rules.js';
import { DEFAULT_SETTINGS } from '../js/config.js';

const s = { ...DEFAULT_SETTINGS };
const R = 0.0335;

test('off side is on the left for a right-hander by default', () => {
  assert.equal(offSign({ batter: 'right', offSideOnLeft: true }), -1);
  assert.equal(offSign({ batter: 'left', offSideOnLeft: true }), 1);
});

test('pitching classification', () => {
  assert.equal(classifyPitching(0, s, R), PITCHING.IN_LINE);
  assert.equal(classifyPitching(-0.4, s, R), PITCHING.OUTSIDE_OFF);  // right-hander: off = -x
  assert.equal(classifyPitching(0.4, s, R), PITCHING.OUTSIDE_LEG);
  assert.equal(classifyPitching(null, s, R), PITCHING.FULL_TOSS);
  assert.equal(classifyPitching(0.4, { ...s, batter: 'left' }, R), PITCHING.OUTSIDE_OFF);
});

test('impact classification and umpire call band', () => {
  const sR = { ...s, R };
  assert.equal(classifyImpact(0.05, sR), IMPACT.IN_LINE);
  assert.equal(classifyImpact(-0.13, sR), IMPACT.UMPIRES_CALL);
  assert.equal(classifyImpact(-0.3, sR), IMPACT.OUTSIDE_OFF);
  assert.equal(classifyImpact(0.3, sR), IMPACT.OUTSIDE_LEG);
});

test('wickets classification', () => {
  assert.equal(classifyWickets([0, 0.4], s, R), WICKETS.HITTING);
  assert.equal(classifyWickets([0.13, 0.4], s, R), WICKETS.UMPIRES_CALL);
  assert.equal(classifyWickets([0, 0.73], s, R), WICKETS.UMPIRES_CALL);
  assert.equal(classifyWickets([0.3, 0.4], s, R), WICKETS.MISSING);
  assert.equal(classifyWickets(null, s, R), WICKETS.MISSING);
});

test('plumb LBW is out', () => {
  assert.equal(decide({ bounceX: 0, impactX: 0.02, atStumps: [0.01, 0.3] }, s, R).verdict, 'OUT');
});

test('pitching outside leg is not out unless the gully rule allows it', () => {
  const g = { bounceX: 0.4, impactX: 0.05, atStumps: [0.0, 0.3] };
  assert.equal(decide(g, s, R).verdict, 'NOT OUT');
  assert.equal(decide(g, { ...s, ignoreLegSidePitching: true }, R).verdict, 'OUT');
});

test('impact outside off: out only if no shot offered', () => {
  const g = { bounceX: -0.1, impactX: -0.35, atStumps: [-0.05, 0.3] };
  assert.equal(decide(g, s, R, true).verdict, 'NOT OUT');
  assert.equal(decide(g, s, R, false).verdict, 'OUT');
});

test("umpire's call follows the setting", () => {
  const g = { bounceX: 0, impactX: 0, atStumps: [0.13, 0.3] };
  const a = decide(g, s, R);
  assert.equal(a.verdict, 'NOT OUT'); assert.ok(a.umpiresCall);
  assert.equal(decide(g, { ...s, umpiresCallOut: true }, R).verdict, 'OUT');
});

test('missing is not out', () => {
  assert.equal(decide({ bounceX: 0, impactX: 0, atStumps: [0, 0.95] }, s, R).verdict, 'NOT OUT');
});
