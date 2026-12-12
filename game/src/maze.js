// Maze generation and route-finding: carve a perfect maze, braid in a few loops,
// then place keys in far dead ends, thorns in other dead ends, oil and moon gates.
import { makeRng, shuffle } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, wall: 1, opposite: 4 },
  { dx: 1, dy: 0, wall: 2, opposite: 8 },
  { dx: 0, dy: 1, wall: 4, opposite: 1 },
  { dx: -1, dy: 0, wall: 8, opposite: 2 },
];

export function cellIndex(maze, x, y) { return y * maze.cols + x; }
export function cellXY(maze, index) { return { x: index % maze.cols, y: Math.floor(index / maze.cols) }; }

function carvePerfectMaze(cols, rows, rng) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const seen = new Uint8Array(cols * rows);
  const stack = [0];
  seen[0] = 1;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const cx = current % cols, cy = Math.floor(current / cols);
    const options = DIRS.filter((d) => {
      const nx = cx + d.dx, ny = cy + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[ny * cols + nx];
    });
    if (!options.length) { stack.pop(); continue; }
    const dir = options[Math.floor(rng() * options.length)];
    const next = (cy + dir.dy) * cols + (cx + dir.dx);
    walls[current] &= ~dir.wall;
    walls[next] &= ~dir.opposite;
    seen[next] = 1;
    stack.push(next);
  }
  return walls;
}

// Knock through a few extra walls so a wrong turn can loop back instead of always backtracking.
function braidLoops(maze, rng, fraction) {
  const { cols, rows, walls } = maze;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (rng() > fraction) continue;
    const dir = DIRS[Math.floor(rng() * 4)];
    const nx = x + dir.dx, ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    walls[y * cols + x] &= ~dir.wall;
    walls[ny * cols + nx] &= ~dir.opposite;
  }
}

export function neighbours(maze, index) {
  const { x, y } = cellXY(maze, index);
  const out = [];
  for (const dir of DIRS) {
    if (maze.walls[index] & dir.wall) continue;
    const nx = x + dir.dx, ny = y + dir.dy;
    if (nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows) out.push(ny * maze.cols + nx);
  }
  return out;
}

// Breadth-first distances (and parents) from one cell: the workhorse for placement and click-to-walk.
export function floodFrom(maze, start, blocked = null) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const parent = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [start];
  dist[start] = 0;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const next of neighbours(maze, current)) {
      if (dist[next] !== -1) continue;
      if (blocked && blocked.has(next)) continue;
      dist[next] = dist[current] + 1;
      parent[next] = current;
      queue.push(next);
    }
  }
  return { dist, parent };
}

export function pathBetween(maze, start, goal) {
  if (start === goal) return [start];
  // Click-walk routes around moon gates (stepping in teleports); a gate is only
  // entered when it is the clicked goal itself.
  const blocked = new Set((maze.portals || []).filter((c) => c !== goal && c !== start));
  const { dist, parent } = floodFrom(maze, start, blocked.size ? blocked : null);
  if (dist[goal] < 0) return [];
  const path = [];
  for (let at = goal; at !== -1; at = parent[at]) path.push(at);
  return path.reverse();
}

function deadEnds(maze) {
  const ends = [];
  for (let i = 0; i < maze.cols * maze.rows; i++) {
    if (neighbours(maze, i).length === 1) ends.push(i);
  }
  return ends;
}

// Pick spread-out cells: far from the start and far from each other, so keys force real detours.
function pickSpread(maze, candidates, count, distFromStart, rng) {
  const pool = shuffle(rng, [...candidates]);
  const picked = [];
  while (picked.length < count && pool.length) {
    let best = null, bestScore = -1;
    for (const cell of pool) {
      const { x, y } = cellXY(maze, cell);
      let nearest = 999;
      for (const other of picked) {
        const o = cellXY(maze, other);
        nearest = Math.min(nearest, Math.abs(o.x - x) + Math.abs(o.y - y));
      }
      const score = distFromStart[cell] + nearest * 2.2 + rng() * 3;
      if (score > bestScore) { bestScore = score; best = cell; }
    }
    picked.push(best);
    pool.splice(pool.indexOf(best), 1);
  }
  return picked;
}

export function generateMaze(level, seed) {
  const rng = makeRng(seed);
  const maze = { cols: level.cols, rows: level.rows, walls: carvePerfectMaze(level.cols, level.rows, rng) };
  braidLoops(maze, rng, level.braid);
  maze.start = cellIndex(maze, 0, level.rows - 1);
  maze.exit = cellIndex(maze, level.cols - 1, 0);
  const { dist } = floodFrom(maze, maze.start);
  maze.solutionLength = dist[maze.exit];

  const ends = deadEnds(maze).filter((c) => c !== maze.start && c !== maze.exit);
  const farEnds = ends.filter((c) => dist[c] >= Math.floor(maze.solutionLength * 0.35));
  maze.keys = pickSpread(maze, farEnds.length >= level.keys ? farEnds : ends, level.keys, dist, rng)
    .map((cell) => ({ cell, taken: false }));
  const keyCells = new Set(maze.keys.map((k) => k.cell));
  const thornPool = ends.filter((c) => !keyCells.has(c));
  maze.thorns = pickSpread(maze, thornPool, Math.min(level.thorns, thornPool.length), dist, rng)
    .map((cell) => ({ cell, sprung: false }));

  const open = [];
  for (let i = 0; i < maze.cols * maze.rows; i++) {
    if (i !== maze.start && i !== maze.exit && !keyCells.has(i) && dist[i] > 4) open.push(i);
  }
  maze.oilFlasks = pickSpread(maze, open, level.oilFlasks, dist, rng).map((cell) => ({ cell, taken: false }));
  maze.portals = [];
  if (level.portals) {
    // Moon gates sit in dead ends: stepping in is always a choice, never a corridor
    // you merely pass through, so click-walk routing around them stays connected.
    const thornCells = new Set(maze.thorns.map((t) => t.cell));
    const gatePool = ends.filter((c) => !keyCells.has(c) && !thornCells.has(c) && dist[c] > maze.solutionLength * 0.3);
    const pair = pickSpread(maze, gatePool, 2, dist, rng);
    if (pair.length === 2) maze.portals = pair;
  }
  return maze;
}

// Expand cells to a tile grid (wall tiles between cells) for smooth movement and drawing.
export function tileGrid(maze) {
  const tw = maze.cols * 2 + 1, th = maze.rows * 2 + 1;
  const solid = new Uint8Array(tw * th).fill(1);
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    solid[(y * 2 + 1) * tw + (x * 2 + 1)] = 0;
    const walls = maze.walls[y * maze.cols + x];
    if (!(walls & 2)) solid[(y * 2 + 1) * tw + (x * 2 + 2)] = 0;
    if (!(walls & 4)) solid[(y * 2 + 2) * tw + (x * 2 + 1)] = 0;
  }
  return { tw, th, solid };
}

export function cellToTile(maze, cell) {
  const { x, y } = cellXY(maze, cell);
  return { x: x * 2 + 1.5, y: y * 2 + 1.5 }; // tile-centre coordinates
}
