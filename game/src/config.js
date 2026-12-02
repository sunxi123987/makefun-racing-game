// config.js — every tunable number of EMBER CIRCUIT in one place.
// Track shape, car personalities, race rules. No logic lives here.

export const WORLD = { width: 2400, height: 1600 };

export const RACE = {
  laps: 3,
  totalCars: 6,
  countdownSeconds: 3,
  // Display speed: world px/s * this = km/h shown on the HUD.
  kmhPerPxPerSec: 0.36,
};

// The circuit, as control points for the Catmull-Rom spline in track.js.
// A long start straight, a sweeping right-hander, a top straight with a
// kink, a tight left hairpin, and a fast downhill run back to the line.
export const TRACK_CONTROL_POINTS = [
  { x: 420, y: 1240 },
  { x: 900, y: 1310 },
  { x: 1450, y: 1290 },
  { x: 1900, y: 1160 },
  { x: 2090, y: 830 },
  { x: 2000, y: 520 },
  { x: 1680, y: 360 },
  { x: 1240, y: 300 },
  { x: 1010, y: 430 },
  { x: 1180, y: 560 },
  { x: 900, y: 620 },
  { x: 640, y: 520 },
  { x: 480, y: 760 },
  { x: 330, y: 1000 },
];

export const TRACK = {
  halfWidth: 52,
  kerbLength: 26,
  samplesPerSegment: 42,
};

// Three cars that play differently. The player picks one on the title
// screen; the AI field mixes all three.
export const CAR_DEFS = [
  {
    id: 'ember',
    name: 'EMBER GT',
    color: '#ff4a2d',
    dark: '#a11f0e',
    topSpeed: 560,
    accel: 430,
    grip: 0.92,
    steer: 2.7,
    blurb: 'Balanced — quick everywhere, forgiving in the hairpin.',
  },
  {
    id: 'dusk',
    name: 'DUSK RAY',
    color: '#2d7dff',
    dark: '#123f8f',
    topSpeed: 610,
    accel: 390,
    grip: 0.82,
    steer: 2.5,
    blurb: 'Fastest on the straights, loose when you throw it around.',
  },
  {
    id: 'terra',
    name: 'TERRA CUB',
    color: '#37c978',
    dark: '#14663a',
    topSpeed: 520,
    accel: 470,
    grip: 1.0,
    steer: 3.0,
    blurb: 'Grips like glue, rockets out of slow corners.',
  },
];

// The AI field: name, car, skill (1 = sharpest). Rubber-banding in ai.js
// keeps the pack close; skill sets each driver's base pace.
export const AI_DRIVERS = [
  { name: 'VEX', car: 'dusk', skill: 0.99, color: '#ffb02d' },
  { name: 'NOVA', car: 'ember', skill: 0.97, color: '#c95cff' },
  { name: 'ORIN', car: 'terra', skill: 0.95, color: '#2dd4ff' },
  { name: 'KITE', car: 'dusk', skill: 0.93, color: '#ff7ad9' },
  { name: 'SOLA', car: 'ember', skill: 0.90, color: '#e8e8e8' },
];

export const PALETTE = {
  grassA: '#3f7a34',
  grassB: '#37702e',
  asphalt: '#3a3d44',
  asphaltEdge: '#2c2f35',
  kerbRed: '#d8402e',
  kerbWhite: '#f2f2f2',
  lineWhite: '#e8e8e8',
  hudBg: 'rgba(12, 14, 18, 0.78)',
  hudText: '#f5f5f0',
  hudAccent: '#ffb02d',
};
