// Default dimensions and tunables. All lengths in metres.

export const GRAVITY = 9.81;

export const BALLS = {
  leather: { label: 'Leather (cricket) ball', radius: 0.0360 },
  tennis:  { label: 'Tennis ball (taped or plain)', radius: 0.0335 },
  rubber:  { label: 'Rubber / plastic ball', radius: 0.0340 },
};

export const BALL_COLOURS = {
  any:    { label: 'Any colour (motion only)' },
  red:    { label: 'Red', hue: [340, 20], minSat: 0.35 },
  white:  { label: 'White', minVal: 0.75, maxSat: 0.25 },
  yellow: { label: 'Tennis yellow / green', hue: [45, 95], minSat: 0.35 },
  pink:   { label: 'Pink', hue: [300, 345], minSat: 0.25 },
  orange: { label: 'Orange', hue: [15, 45], minSat: 0.4 },
};

export const DEFAULT_SETTINGS = {
  pitchLength: 20.12,        // stump to stump (22 yards)
  stumpWidth: 0.2286,        // outside edge to outside edge (9 in)
  stumpHeight: 0.711,        // top of the bails (28 in)
  nearRefMode: 'bowler',     // 'bowler' = near marks are the bowler's stumps; 'custom' = other marks
  nearRefDistance: 20.12,    // custom near marks: distance from the batter's stumps
  nearRefWidth: 0.2286,      // custom near marks: gap between them
  bowlerStumpWidth: 0,       // 0 = same as the batter's stumps
  lengthUnit: 'm',           // unit shown on the pitch-size screen
  stepLength: 0.8,           // metres per step when pacing out the pitch
  ball: 'tennis',
  ballColour: 'any',
  batter: 'right',           // 'right' | 'left'
  offSideOnLeft: true,       // for a right-hander seen from the bowler's end
  umpiresCallOut: false,     // gully rule: treat umpire's call as OUT
  ignoreLegSidePitching: false, // gully rule: allow LBW pitching outside leg
  speak: true,               // announce the verdict out loud
  bufferSeconds: 3,
  memoryMB: 150,             // frame buffer budget (lower on old phones)
  procWidth: 480,
  monteCarloSamples: 400,
  diffThreshold: 18,         // grey-level change that counts as motion
  maxImpactDistance: 5,      // refuse to judge if the track ends further out
};

// Ratio of ball widths inside the zone for "umpire's call" style margins.
export const UMPIRES_CALL_FRACTION = 0.5;

// Track-quality thresholds.
export const MIN_TRACK_POINTS = 5;
export const MAX_REPROJECTION_PX = 6;
