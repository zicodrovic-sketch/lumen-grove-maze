// Lumen Grove tuning: canvas layout, the five groves, and the night palette.
// One clear job: every number another file needs lives here, named for what it does.

export const VIEW = { width: 1280, height: 800 };
export const MAZE_BOX = { x: 24, y: 86, width: 872, height: 690 };
export const HUD_BOX = { x: 916, y: 24, width: 340, height: 752 };
export const STEP = 1 / 120;
export const PLAYER_SPEED = 7.4; // tiles per second
export const PLAYER_RADIUS = 0.31; // in tiles
export const OIL_START = 100;
export const OIL_DRAIN_PER_SECOND = 0.42;
export const FLARE_OIL_COST = 12;
export const FLARE_SECONDS = 4.5;
export const THORN_TIME_PENALTY = 4; // seconds added to the run clock
export const THORN_OIL_PENALTY = 6;
export const CHALK_PER_LEVEL = 6;

// Each grove is harder for a reason: bigger, more keys, more thorn dead ends,
// fewer loops to escape through, and from grove 3 a pair of moon gates.
export const LEVELS = [
  { name: 'First Embers', cols: 13, rows: 9, keys: 2, thorns: 2, oilFlasks: 2, braid: 0.16, portals: false, par: 60 },
  { name: 'Teak Hollow', cols: 16, rows: 11, keys: 3, thorns: 4, oilFlasks: 3, braid: 0.12, portals: false, par: 90 },
  { name: 'Moon Gate Grove', cols: 18, rows: 12, keys: 3, thorns: 5, oilFlasks: 3, braid: 0.10, portals: true, par: 115 },
  { name: 'Thornheart', cols: 21, rows: 14, keys: 4, thorns: 8, oilFlasks: 4, braid: 0.07, portals: true, par: 155 },
  { name: 'The Last Lantern', cols: 24, rows: 16, keys: 4, thorns: 10, oilFlasks: 4, braid: 0.05, portals: true, par: 205 },
];

export const PALETTE = {
  night: '#07131c', nightDeep: '#040b12', panel: '#0d2231', panelEdge: '#2a5a6b',
  hedge: '#14532d', hedgeLight: '#22c55e', hedgeDark: '#0a2e1a',
  floorSeen: '#e8d8ae', floorSeenEdge: '#cbb27e', floorHidden: '#16303f', floorHiddenEdge: '#1f4356',
  ink: '#f4ead2', muted: '#9fc3c9', gold: '#fbbf24', ember: '#fb923c', exit: '#4ade80',
  danger: '#f87171', portal: '#c084fc', thread: '#f59e0b',
};

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
