// Screenshot scenes behind ?shot=cover|deep|title|clear. Each stages the real game:
// an autopilot path-walks the actual maze (collecting keys, springing nothing it
// can avoid), so every frame is a true render of a run in progress.
import { STEP } from './config.js';
import { pathBetween } from './maze.js';
import { SCREEN_CLEAR, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { EVENT_LEVEL_CLEAR } from './world.js';

const IDLE = { x: 0, y: 0 };

// Walk the real rules along the shortest route to a cell, step by fixed step.
function walkTo(world, cell, maxSeconds = 90) {
  if (!world.setPathTo(cell)) return EVENT_LEVEL_CLEAR * 0;
  let events = 0;
  for (let i = 0; i < maxSeconds / STEP && world.path.length; i++) {
    events |= world.step(STEP, IDLE);
    if (events & EVENT_LEVEL_CLEAR) break;
  }
  return events;
}

function nearestKeyCell(world) {
  let best = null, bestLength = Infinity;
  for (const key of world.maze.keys) {
    if (key.taken) continue;
    const length = pathBetween(world.maze, world.cell, key.cell).length;
    if (length < bestLength) { bestLength = length; best = key.cell; }
  }
  return best;
}

// Walk part-way toward a goal so the frame catches the run mid-route, map half filled.
function walkPartWay(world, cell, fraction) {
  const route = pathBetween(world.maze, world.cell, cell);
  if (route.length < 3) return walkTo(world, cell);
  const stop = route[Math.max(1, Math.floor(route.length * fraction))];
  return walkTo(world, stop);
}

export function stageShot(name, world) {
  if (name === 'title') {
    world.loadLevel(0);
    const key = nearestKeyCell(world);
    if (key !== null) walkPartWay(world, key, 0.55);
    return SCREEN_TITLE;
  }
  if (name === 'deep') {
    // Grove 3: moon gates, a flare burning, chalk down, two keys in hand.
    world.loadLevel(2);
    world.totalScore = 1240;
    let key = nearestKeyCell(world);
    if (key !== null) walkTo(world, key);
    world.dropChalk();
    key = nearestKeyCell(world);
    if (key !== null) walkPartWay(world, key, 0.62);
    world.useFlare();
    for (let i = 0; i < 0.8 / STEP; i++) world.step(STEP, IDLE);
    return SCREEN_PLAY;
  }
  if (name === 'clear') {
    // Finish grove 1 for real: every key, then out the gate.
    world.loadLevel(0);
    for (let guard = 0; guard < 6 && !world.exitOpen; guard++) {
      const key = nearestKeyCell(world);
      if (key === null) break;
      walkTo(world, key);
    }
    walkTo(world, world.maze.exit);
    return SCREEN_CLEAR;
  }
  // Cover: grove 2 mid-run — one key held, thread trailing, map filling, exit beacon lit.
  world.loadLevel(1);
  world.totalScore = 650;
  let key = nearestKeyCell(world);
  if (key !== null) walkTo(world, key);
  world.dropChalk();
  key = nearestKeyCell(world);
  if (key !== null) walkPartWay(world, key, 0.58);
  for (let i = 0; i < 0.5 / STEP; i++) world.step(STEP, IDLE);
  return SCREEN_PLAY;
}
