// Lumen Grove entry point: fixed-step loop, screen flow, and wiring input,
// sound and rendering to the world. ?shot=cover|deep|title|clear stages a scene.
import { SoundBank } from './audio.js';
import { LEVELS, STEP } from './config.js';
import {
  ACTION_CHALK, ACTION_CONFIRM, ACTION_FLARE, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, Input,
} from './input.js';
import {
  CHALK_BUTTON, FLARE_BUTTON, Renderer, SCREEN_CLEAR, SCREEN_FLAME_OUT, SCREEN_PAUSED,
  SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, pointToCell,
} from './render.js';
import { stageShot } from './shots.js';
import {
  EVENT_BUMP, EVENT_CHALK, EVENT_FLAME_OUT, EVENT_FLARE, EVENT_KEY, EVENT_LEVEL_CLEAR,
  EVENT_LOCKED, EVENT_OIL, EVENT_PORTAL, EVENT_THORN, World,
} from './world.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261212;
const world = new World(seed);
const renderer = new Renderer(canvas);
const sound = new SoundBank();
let screen = SCREEN_TITLE;
let accumulator = 0;
let last = performance.now();

function announce(text) { status.textContent = text; }

function startRun() {
  world.totalScore = 0;
  world.totalTime = 0;
  world.totalSteps = 0;
  world.loadLevel(0);
  screen = SCREEN_PLAY;
  announce(`Grove 1, ${LEVELS[0].name}. Find ${world.maze.keys.length} ember keys, then reach the exit.`);
}

function confirm() {
  sound.wake();
  if (screen === SCREEN_TITLE || screen === SCREEN_WIN) startRun();
  else if (screen === SCREEN_CLEAR) {
    if (world.levelIndex + 1 < LEVELS.length) {
      world.loadLevel(world.levelIndex + 1);
      screen = SCREEN_PLAY;
      announce(`Grove ${world.levelIndex + 1}, ${world.level.name}.`);
    } else screen = SCREEN_WIN;
  } else if (screen === SCREEN_FLAME_OUT) {
    world.loadLevel(world.levelIndex);
    screen = SCREEN_PLAY;
    announce('Lantern relit. Try the grove again.');
  } else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
}

function inside(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

const input = new Input(canvas, (x, y, rightButton) => {
  sound.wake();
  if (screen !== SCREEN_PLAY) { confirm(); return; }
  if (inside(FLARE_BUTTON, x, y)) { if (world.useFlare() & EVENT_FLARE) sound.flare(); return; }
  if (inside(CHALK_BUTTON, x, y) || rightButton) { if (world.dropChalk() & EVENT_CHALK) sound.chalk(); return; }
  const cell = pointToCell(world, x, y);
  if (cell >= 0 && world.setPathTo(cell)) announce('Walking the route you clicked.');
});

function handleEvents(events) {
  if (events & EVENT_KEY) { sound.key(); announce(`Ember key ${world.keysHeld} of ${world.maze.keys.length}.`); }
  if (events & EVENT_OIL) { sound.oil(); announce('Oil flask. Lantern refilled.'); }
  if (events & EVENT_THORN) { sound.thorn(); announce('Thorns! Plus 4 seconds, oil lost.'); }
  if (events & EVENT_PORTAL) { sound.portal(); announce('Through the moon gate.'); }
  if (events & EVENT_BUMP) sound.bump();
  if (events & EVENT_LOCKED) { sound.locked(); announce('The exit gate is locked. More ember keys needed.'); }
  if (events & EVENT_LEVEL_CLEAR) {
    sound.clear();
    screen = SCREEN_CLEAR;
    announce(`Grove cleared in ${Math.round(world.clock)} seconds.`);
  }
  if (events & EVENT_FLAME_OUT) {
    sound.flameOut();
    screen = SCREEN_FLAME_OUT;
    announce('The flame died. Press Enter to retry.');
  }
}

function handleActions() {
  const actions = input.takeActions();
  if (!actions) return;
  sound.wake();
  if (actions & ACTION_MUTE) sound.muted = !sound.muted;
  if (actions & ACTION_CONFIRM) confirm();
  else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
  else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
  if (screen === SCREEN_PLAY && (actions & ACTION_FLARE) && (world.useFlare() & EVENT_FLARE)) sound.flare();
  if (screen === SCREEN_PLAY && (actions & ACTION_CHALK) && (world.dropChalk() & EVENT_CHALK)) sound.chalk();
  if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
    world.loadLevel(world.levelIndex);
    screen = SCREEN_PLAY;
    announce('Grove restarted.');
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  accumulator += Math.min((now - last) / 1000, 0.25);
  last = now;
  handleActions();
  if (screen === SCREEN_PLAY) {
    while (accumulator >= STEP && screen === SCREEN_PLAY) {
      handleEvents(world.step(STEP, input.direction()));
      accumulator -= STEP;
    }
  } else accumulator = 0;
  renderer.draw(world, screen, now / 1000);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
});

const shot = params.get('shot');
if (shot) {
  screen = stageShot(shot, world);
  renderer.draw(world, screen, 2.4); // one fixed-time frame, then keep animating gently
  requestAnimationFrame(frame);
} else {
  announce('Lumen Grove. Press Enter or click to begin.');
  requestAnimationFrame(frame);
}
