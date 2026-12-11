// Demo deliveries (also used by tools/benchmark.mjs). Lengths in metres for a
// 22-yard pitch; the demo rescales them to the configured pitch length.
export const SCENARIOS = [
  { name: 'Plumb in front', d: { release: [0.25, 2.1, 19], bounce: [0.02, 5.2], padZ: 1.4 } },
  { name: 'Missing leg', d: { release: [0.5, 2.1, 19], bounce: [0.05, 5.5], sideways: 1.8, padZ: 1.6 } },
  { name: 'Pitched outside leg', d: { release: [0.6, 2.1, 19], bounce: [0.42, 5.0], sideways: -1.8, padZ: 1.4 } },
  { name: 'Going over the top', d: { release: [0.2, 2.1, 19], bounce: [0, 8.8], bounceRestitution: 0.95, padZ: 2.6 } },
  { name: "Clipping off stump (umpire's call)", d: { release: [0.1, 2.1, 19], bounce: [-0.05, 4.6], sideways: -0.12, padZ: 1.2 } },
  { name: 'Hit outside off, playing a shot', d: { release: [0.1, 2.1, 19], bounce: [-0.05, 4.6], sideways: -0.45, padZ: 1.2 } },
  { name: 'Yorker on the toe', d: { release: [0.2, 2.2, 19], bounce: [0.0, 1.6], speed: 26, padZ: 0.9 } },
];
