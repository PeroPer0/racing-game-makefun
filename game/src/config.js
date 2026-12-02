// Neon Coast GP — shared tuning: track shape, cars, physics, colours.
// Everything the other modules need lives here so a balance tweak is one edit.

export const WORLD = { width: 2600, height: 1800 };

export const TRACK = {
  halfWidth: 62,
  samples: 1200,
  checkpointCount: 8,
  // Closed loop, y grows downward. Start/finish sits mid-way along the long
  // bottom straight, so the grid forms on straight asphalt, facing east.
  // Shape, in order: long straight -> fast right sweeper (east) -> S-bends (north)
  // -> tight hairpin (west) -> back to the straight. Memorable at a glance.
  controlPoints: [
    [1500, 1300],
    [1950, 1240],
    [2150, 1000],
    [2180, 700],
    [2000, 450],
    [1650, 330],
    [1300, 430],
    [1000, 330],
    [650, 380],
    [430, 600],
    [400, 900],
    [330, 1150],
    [300, 1300],
    [900, 1330],
  ],
};

// Three cars the player can pick. Same physics core, different character:
// top speed, acceleration and grip trade against each other.
export const PLAYER_CARS = [
  {
    id: 'comet',
    name: 'Comet GT',
    tag: 'Balanced all-rounder',
    color: '#ffd21f',
    accent: '#ff7a1a',
    topSpeed: 520,
    accel: 430,
    grip: 1.0,
    desc: 'Speed 3 · Accel 3 · Handling 3',
  },
  {
    id: 'falcon',
    name: 'Falcon S',
    tag: 'Top-speed monster',
    color: '#ffcf3d',
    accent: '#e8b400',
    topSpeed: 585,
    accel: 380,
    grip: 0.92,
    desc: 'Speed 5 · Accel 2 · Handling 2',
  },
  {
    id: 'viper',
    name: 'Viper R',
    tag: 'Cornering scalpel',
    color: '#ffe45e',
    accent: '#c98a00',
    topSpeed: 485,
    accel: 480,
    grip: 1.14,
    desc: 'Speed 2 · Accel 4 · Handling 5',
  },
];

// AI opponents: colour, silhouette accent and skill (top-speed factor).
export const AI_DRIVERS = [
  { name: 'Nova', color: '#ff3b5c', topSpeed: 0.99, accel: 1.0, grip: 1.0, offset: -26 },
  { name: 'Blitz', color: '#3b82ff', topSpeed: 0.96, accel: 0.98, grip: 1.0, offset: 24 },
  { name: 'Jade', color: '#2ee66b', topSpeed: 0.94, accel: 0.96, grip: 1.0, offset: -8 },
  { name: 'Violet', color: '#b45cff', topSpeed: 0.91, accel: 0.94, grip: 1.0, offset: 10 },
];

export const PHYSICS = {
  brake: 760,
  reverseTop: 160,
  steerRate: 2.05, // rad/s at full lock, scaled by speed and grip
  steerAtSpeed: 0.55, // steering authority left at top speed
  offTrackDrag: 2.4, // extra 1/s drag while off the asphalt
  offTrackTop: 210, // speed cap while off the asphalt
  wallBounce: 0.55, // speed kept after hitting the wall
  driftGrip: 0.32, // lateral grip while the handbrake is held
  normalGrip: 0.92, // lateral grip otherwise (1 = perfect)
  driftNitroGain: 26, // nitro points per second of drifting
  nitroDrain: 42,
  nitroBoost: 210, // extra top speed while nitro burns
  nitroAccel: 300,
};

export const RACE = {
  laps: 3,
  countdownMs: 3000,
  aiCount: 4,
};

export const COLORS = {
  seaDeep: '#06283f',
  seaShallow: '#0b4a6b',
  sand: '#c9a86a',
  grass: '#0b1a2c',
  asphalt: '#2b3040',
  asphaltEdge: '#171b26',
  neonCyan: '#22e6ff',
  neonPink: '#ff2ea6',
  curbRed: '#ff4757',
  curbWhite: '#f1f2f6',
  startWhite: '#f5f6fa',
  startBlack: '#1e272e',
  hudText: '#f5f6fa',
  hudDim: '#a4b0be',
};
