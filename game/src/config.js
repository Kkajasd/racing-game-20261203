// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A 5-lap race against three rivals. */
export const RACE_LAPS = 5;
export const RIVAL_COUNT = 3;

export const CAR = {
  length: 38,
  width: 20,
  /** px/s^2 of throttle on asphalt. */
  accel: 430,
  /** px/s^2 of braking. */
  brake: 820,
  /** px/s^2 of reversing. */
  reverseAccel: 280,
  /** Top speed on asphalt, px/s (shows as ~166 km/h). */
  maxSpeed: 460,
  /** Top reverse speed, px/s. */
  maxReverse: 150,
  /** Top speed on grass, px/s. */
  grassMaxSpeed: 210,
  /** Steering rate at full lock, rad/s. */
  turnRate: 3.1,
  /** Speed (px/s) at which steering reaches full lock. */
  turnFullAt: 170,
};

/** The circuit: a closed loop through these control points (Catmull-Rom), driven counter-clockwise. */
export const TRACK = {
  width: 122,
  points: [
    [240, 580],
    [220, 220],
    [380, 130],
    [700, 110],
    [980, 140],
    [1080, 300],
    [1060, 480],
    [900, 580],
    [640, 610],
  ],
  /** Start/finish line sits on the top straight, cars heading +x. */
  startPoint: [520, 118],
};

/** Rivals: name, colour, target speed on the straights. The player is quicker than all three. */
export const RIVALS = [
  { name: 'AZURE', color: '#2f7bff', dark: '#1c4fb0', speed: 418 },
  { name: 'SOLAR', color: '#ffc93c', dark: '#b98a12', speed: 398 },
  { name: 'VIOLET', color: '#9b5cff', dark: '#6a34c8', speed: 378 },
];

export const PLAYER = { name: 'EMBER', color: '#ff4d2e', dark: '#b3270f' };

export const PALETTE = {
  grass: '#3e7a37',
  grassLight: '#478a3e',
  grassDark: '#356b30',
  asphalt: '#43484f',
  asphaltEdge: '#2b2e33',
  edgeLine: '#e8e8e8',
  curbRed: '#d8402f',
  curbWhite: '#f2f2f2',
  tree: '#2c5c26',
  treeLight: '#3f8a35',
  tire: '#1c1e22',
  panel: 'rgba(12, 16, 22, 0.72)',
  text: '#f4f6f8',
  muted: '#aab2bd',
  accent: '#ffb03a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total race time is kept between visits (this browser only). */
export const BEST_KEY = 'ember-circuit.best';

/** km/h shown per px/s of speed. */
export const KMH_PER_PXS = 0.36;
