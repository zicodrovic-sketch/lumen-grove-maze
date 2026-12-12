// The run itself: player movement with wall collision, lantern oil, tools
// (flare, chalk), thorn traps, moon gates, keys, the locked exit, and scoring.
import {
  CHALK_PER_LEVEL, FLARE_OIL_COST, FLARE_SECONDS, LEVELS, OIL_DRAIN_PER_SECOND,
  OIL_START, PLAYER_RADIUS, PLAYER_SPEED, THORN_OIL_PENALTY, THORN_TIME_PENALTY,
} from './config.js';
import { cellToTile, cellXY, generateMaze, pathBetween, tileGrid } from './maze.js';

export const EVENT_NONE = 0;
export const EVENT_KEY = 1;
export const EVENT_OIL = 2;
export const EVENT_THORN = 4;
export const EVENT_PORTAL = 8;
export const EVENT_FLARE = 16;
export const EVENT_CHALK = 32;
export const EVENT_BUMP = 64;
export const EVENT_LEVEL_CLEAR = 128;
export const EVENT_FLAME_OUT = 256;
export const EVENT_LOCKED = 512;

export class World {
  constructor(seed = 20261212) {
    this.seed = seed;
    this.levelIndex = 0;
    this.totalScore = 0;
    this.totalTime = 0;
    this.totalSteps = 0;
    this.loadLevel(0);
  }

  loadLevel(index) {
    this.levelIndex = index;
    this.level = LEVELS[index];
    this.maze = generateMaze(this.level, this.seed + index * 7919);
    this.tiles = tileGrid(this.maze);
    const start = cellToTile(this.maze, this.maze.start);
    this.player = { x: start.x, y: start.y, faceX: 1, faceY: 0, moving: false, walkPhase: 0 };
    this.cell = this.maze.start;
    this.explored = new Set();
    this.thread = [this.maze.start]; // the golden thread of visited cells
    this.chalkMarks = new Set();
    this.chalkLeft = CHALK_PER_LEVEL;
    this.oil = OIL_START;
    this.time = 0;
    this.penalty = 0;
    this.steps = 0;
    this.keysHeld = 0;
    this.flareLeft = 0;
    this.stingLeft = 0;
    this.portalCooldown = 0;
    this.lockedFlash = 0;
    this.bumpCooldown = 0;
    this.path = []; // click-to-walk waypoints (cells)
    this.pathGoal = null; // remembered so a moon gate can re-route the walk
    this.particles = [];
    this.revealAroundPlayer();
  }

  get clock() { return this.time + this.penalty; }
  get exitOpen() { return this.keysHeld >= this.maze.keys.length; }
  get mapPercent() { return Math.round((this.explored.size / (this.maze.cols * this.maze.rows)) * 100); }
  get revealRadius() { return 2.15 + (this.flareLeft > 0 ? 3.1 : 0) + (this.oil / OIL_START) * 0.55; }

  playerCell() {
    const cx = Math.min(this.maze.cols - 1, Math.max(0, Math.floor(this.player.x / 2)));
    const cy = Math.min(this.maze.rows - 1, Math.max(0, Math.floor(this.player.y / 2)));
    return cy * this.maze.cols + cx;
  }

  revealAroundPlayer() {
    const { x: px, y: py } = cellXY(this.maze, this.cell);
    const r = Math.ceil(this.revealRadius);
    for (let y = Math.max(0, py - r); y <= Math.min(this.maze.rows - 1, py + r); y++) {
      for (let x = Math.max(0, px - r); x <= Math.min(this.maze.cols - 1, px + r); x++) {
        if (Math.hypot(x - px, y - py) <= this.revealRadius) this.explored.add(y * this.maze.cols + x);
      }
    }
  }

  solidAt(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.tiles.tw || ty >= this.tiles.th) return true;
    return this.tiles.solid[ty * this.tiles.tw + tx] === 1;
  }

  // Axis-separated circle-vs-tile collision: slide along hedges, never clip corners.
  moveAxis(dx, dy) {
    const p = this.player, r = PLAYER_RADIUS;
    let bumped = false;
    if (dx !== 0) {
      p.x += dx;
      const edge = dx > 0 ? p.x + r : p.x - r;
      const tx = Math.floor(edge);
      for (const ty of [Math.floor(p.y - r + 0.02), Math.floor(p.y + r - 0.02)]) {
        if (this.solidAt(tx, ty)) { p.x = dx > 0 ? tx - r - 0.001 : tx + 1 + r + 0.001; bumped = true; }
      }
    }
    if (dy !== 0) {
      p.y += dy;
      const edge = dy > 0 ? p.y + r : p.y - r;
      const ty = Math.floor(edge);
      for (const tx of [Math.floor(p.x - r + 0.02), Math.floor(p.x + r - 0.02)]) {
        if (this.solidAt(tx, ty)) { p.y = dy > 0 ? ty - r - 0.001 : ty + 1 + r + 0.001; bumped = true; }
      }
    }
    return bumped;
  }

  setPathTo(cell) {
    const route = pathBetween(this.maze, this.cell, cell);
    this.path = route.slice(1);
    this.pathGoal = this.path.length ? cell : null;
    return this.path.length > 0;
  }

  useFlare() {
    if (this.oil <= FLARE_OIL_COST + 4 || this.flareLeft > 0) return EVENT_NONE;
    this.oil -= FLARE_OIL_COST;
    this.flareLeft = FLARE_SECONDS;
    this.revealAroundPlayer();
    return EVENT_FLARE;
  }

  dropChalk() {
    if (this.chalkLeft <= 0 || this.chalkMarks.has(this.cell)) return EVENT_NONE;
    this.chalkMarks.add(this.cell);
    this.chalkLeft--;
    return EVENT_CHALK;
  }

  burst(x, y, colour, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 1.2 + Math.random() * 2.4;
      this.particles.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.8,
        life: 0.7 + Math.random() * 0.5, colour,
      });
    }
  }

  // One fixed step. input = {x, y} desired direction (keyboard wins over click-path).
  step(dt, input) {
    let events = EVENT_NONE;
    this.time += dt;
    this.oil -= OIL_DRAIN_PER_SECOND * dt;
    this.flareLeft = Math.max(0, this.flareLeft - dt);
    this.stingLeft = Math.max(0, this.stingLeft - dt);
    this.portalCooldown = Math.max(0, this.portalCooldown - dt);
    this.lockedFlash = Math.max(0, this.lockedFlash - dt);
    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    if (this.oil <= 0) { this.oil = 0; return EVENT_FLAME_OUT; }

    let { x: dirX, y: dirY } = input;
    if (dirX !== 0 || dirY !== 0) { this.path = []; this.pathGoal = null; }
    else if (this.path.length) {
      const target = cellToTile(this.maze, this.path[0]);
      const dx = target.x - this.player.x, dy = target.y - this.player.y;
      if (Math.hypot(dx, dy) < 0.09) {
        this.path.shift();
        if (!this.path.length) this.pathGoal = null;
      }
      else { dirX = dx; dirY = dy; }
    }
    const length = Math.hypot(dirX, dirY);
    this.player.moving = length > 0.01;
    if (this.player.moving) {
      dirX /= length; dirY /= length;
      this.player.faceX = dirX; this.player.faceY = dirY;
      const bumpedX = this.moveAxis(dirX * PLAYER_SPEED * dt, 0);
      const bumpedY = this.moveAxis(0, dirY * PLAYER_SPEED * dt);
      if ((bumpedX || bumpedY) && this.bumpCooldown <= 0) { events |= EVENT_BUMP; this.bumpCooldown = 0.35; }
      this.player.walkPhase += dt * 11;
      if (Math.random() < dt * 9) {
        this.particles.push({
          x: this.player.x + (Math.random() - 0.5) * 0.3, y: this.player.y + 0.3,
          vx: (Math.random() - 0.5) * 0.4, vy: -0.5 - Math.random() * 0.5, life: 0.55, colour: '#d9c9a3',
        });
      }
    }

    const newCell = this.playerCell();
    if (newCell !== this.cell) {
      this.cell = newCell;
      this.steps++;
      this.thread.push(newCell);
      this.revealAroundPlayer();
      events |= this.enterCell(newCell);
    } else if (this.flareLeft > 0) this.revealAroundPlayer();

    for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.2 * dt; p.life -= dt; }
    this.particles = this.particles.filter((p) => p.life > 0);
    return events;
  }

  enterCell(cell) {
    let events = EVENT_NONE;
    for (const key of this.maze.keys) {
      if (!key.taken && key.cell === cell) {
        key.taken = true; this.keysHeld++; this.totalScore += 150;
        const at = cellToTile(this.maze, cell);
        this.burst(at.x, at.y, '#fbbf24', 18);
        events |= EVENT_KEY;
      }
    }
    for (const flask of this.maze.oilFlasks) {
      if (!flask.taken && flask.cell === cell) {
        flask.taken = true; this.oil = Math.min(OIL_START, this.oil + 35); this.totalScore += 25;
        events |= EVENT_OIL;
      }
    }
    for (const thorn of this.maze.thorns) {
      if (!thorn.sprung && thorn.cell === cell) {
        thorn.sprung = true;
        this.penalty += THORN_TIME_PENALTY;
        this.oil = Math.max(1, this.oil - THORN_OIL_PENALTY);
        this.stingLeft = 0.9;
        const at = cellToTile(this.maze, cell);
        this.burst(at.x, at.y, '#f87171', 12);
        events |= EVENT_THORN;
      }
    }
    if (this.maze.portals.includes(cell) && this.portalCooldown <= 0) {
      const other = this.maze.portals.find((c) => c !== cell);
      const at = cellToTile(this.maze, other);
      this.burst(this.player.x, this.player.y, '#c084fc', 16);
      this.player.x = at.x; this.player.y = at.y;
      this.cell = other;
      this.thread.push(other);
      // Re-route an in-progress click-walk from the far gate instead of stranding it.
      const goal = this.pathGoal;
      this.path = [];
      this.pathGoal = null;
      if (goal !== null && goal !== other) this.setPathTo(goal);
      this.portalCooldown = 1.2;
      this.revealAroundPlayer();
      this.burst(at.x, at.y, '#c084fc', 16);
      events |= EVENT_PORTAL;
    }
    if (cell === this.maze.exit) {
      if (this.exitOpen) {
        const timeBonus = Math.max(0, Math.round((this.level.par - this.clock) * 10));
        this.levelScore = 500 + timeBonus + Math.round(this.oil) * 2;
        this.totalScore += this.levelScore;
        this.totalTime += this.clock;
        this.totalSteps += this.steps;
        this.stars = this.clock <= this.level.par ? 3 : this.clock <= this.level.par * 1.6 ? 2 : 1;
        events |= EVENT_LEVEL_CLEAR;
      } else if (this.lockedFlash <= 0) {
        this.lockedFlash = 1.6;
        events |= EVENT_LOCKED;
      }
    }
    return events;
  }
}
