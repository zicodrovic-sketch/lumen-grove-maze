// Drawing Lumen Grove: hedge maze lit by the lantern, fog over unexplored ground,
// the golden thread, exit gate, minimap that fills as you explore, and the HUD.
import { HUD_BOX, LEVELS, MAZE_BOX, PALETTE, VIEW, formatClock } from './config.js';
import { cellToTile, cellXY } from './maze.js';
import { hash2 } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_CLEAR = 'clear';
export const SCREEN_WIN = 'win';
export const SCREEN_FLAME_OUT = 'flameout';

export const FLARE_BUTTON = { x: HUD_BOX.x + 18, y: 606, width: 146, height: 54 };
export const CHALK_BUTTON = { x: HUD_BOX.x + 176, y: 606, width: 146, height: 54 };
const MINIMAP = { x: HUD_BOX.x + 18, y: 112, width: 304, height: 188 };

export function mazeLayout(world) {
  const tile = Math.min(MAZE_BOX.width / world.tiles.tw, MAZE_BOX.height / world.tiles.th);
  return {
    tile,
    ox: MAZE_BOX.x + (MAZE_BOX.width - tile * world.tiles.tw) / 2,
    oy: MAZE_BOX.y + (MAZE_BOX.height - tile * world.tiles.th) / 2,
  };
}

export function pointToCell(world, px, py) {
  const { tile, ox, oy } = mazeLayout(world);
  const cx = Math.floor(((px - ox) / tile - 1) / 2);
  const cy = Math.floor(((py - oy) / tile - 1) / 2);
  if (cx < 0 || cy < 0 || cx >= world.maze.cols || cy >= world.maze.rows) return -1;
  return cy * world.maze.cols + cx;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', cursorY = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word; cursorY += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, cursorY);
  return cursorY;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    canvas.width = VIEW.width;
    canvas.height = VIEW.height;
  }

  draw(world, screen, now) {
    const ctx = this.ctx;
    this.drawBackdrop(now);
    this.drawMaze(world, now);
    this.drawLanternGlow(world, now);
    this.drawHeader(world);
    this.drawHud(world, now);
    if (world.stingLeft > 0) {
      ctx.fillStyle = `rgba(220,38,38,${0.22 * world.stingLeft})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    if (screen === SCREEN_TITLE) this.drawTitle(world, now);
    else if (screen === SCREEN_PAUSED) this.drawBanner('PAUSED', 'Press P or Enter to keep walking the grove.');
    else if (screen === SCREEN_CLEAR) this.drawClear(world);
    else if (screen === SCREEN_WIN) this.drawWin(world);
    else if (screen === SCREEN_FLAME_OUT) {
      this.drawBanner('THE FLAME DIED', 'Your lantern oil ran dry. Press Enter to relight and retry this grove.');
    }
  }

  drawBackdrop(now) {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, '#0a1f2e');
    grad.addColorStop(1, PALETTE.nightDeep);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = 'rgba(244,234,210,0.5)';
    for (let i = 0; i < 70; i++) {
      const x = hash2(i, 7) * VIEW.width, y = hash2(i, 13) * 90;
      ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(now * 0.7 + i));
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  tileSeen(world, tx, ty) {
    for (let cy = Math.floor((ty - 1) / 2); cy <= Math.floor(ty / 2); cy++) {
      for (let cx = Math.floor((tx - 1) / 2); cx <= Math.floor(tx / 2); cx++) {
        if (cx >= 0 && cy >= 0 && cx < world.maze.cols && cy < world.maze.rows
          && world.explored.has(cy * world.maze.cols + cx)) return true;
      }
    }
    return false;
  }

  drawMaze(world, now) {
    const ctx = this.ctx;
    const { tile, ox, oy } = mazeLayout(world);
    const { tw, th, solid } = world.tiles;
    // Ground slab under the whole grove.
    ctx.fillStyle = '#0b2531';
    roundRect(ctx, ox - 10, oy - 10, tw * tile + 20, th * tile + 20, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();

    for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
      const x = ox + tx * tile, y = oy + ty * tile;
      const seen = this.tileSeen(world, tx, ty);
      if (solid[ty * tw + tx]) {
        ctx.fillStyle = seen ? PALETTE.hedge : '#0e2c33';
        roundRect(ctx, x + 0.5, y + 0.5, tile - 1, tile - 1, Math.min(6, tile * 0.32));
        ctx.fill();
        if (seen) {
          ctx.fillStyle = 'rgba(74,222,128,0.55)';
          roundRect(ctx, x + 1.5, y + 1.5, tile - 3, Math.max(2.5, tile * 0.22), 3);
          ctx.fill();
          ctx.fillStyle = 'rgba(187,247,208,0.8)';
          for (let i = 0; i < 3; i++) {
            const lx = x + 3 + hash2(tx * 3 + i, ty) * (tile - 6);
            const ly = y + 3 + hash2(tx, ty * 3 + i) * (tile - 6);
            ctx.beginPath(); ctx.arc(lx, ly, 1.4, 0, Math.PI * 2); ctx.fill();
          }
        }
      } else {
        ctx.fillStyle = seen ? PALETTE.floorSeen : PALETTE.floorHidden;
        ctx.fillRect(x, y, tile + 0.5, tile + 0.5);
        ctx.strokeStyle = seen ? 'rgba(160,128,74,0.35)' : 'rgba(70,130,150,0.25)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
        if (seen && hash2(tx, ty) > 0.72) {
          ctx.fillStyle = 'rgba(146,110,60,0.5)';
          ctx.beginPath();
          ctx.arc(x + tile * (0.25 + hash2(ty, tx) * 0.5), y + tile * 0.5, tile * 0.09, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    this.drawThreadAndPath(world, tile, ox, oy);
    this.drawFeatures(world, tile, ox, oy, now);
    this.drawPlayer(world, tile, ox, oy, now);
    this.drawFireflies(now);
  }

  drawThreadAndPath(world, tile, ox, oy) {
    const ctx = this.ctx;
    // The golden thread: everywhere you have walked, so a wrong turn is visible at a glance.
    if (world.thread.length > 1) {
      ctx.strokeStyle = 'rgba(245,158,11,0.75)';
      ctx.lineWidth = Math.max(2.5, tile * 0.16);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      world.thread.forEach((cell, i) => {
        const at = cellToTile(world.maze, cell);
        const x = ox + at.x * tile, y = oy + at.y * tile;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    // Click-to-walk route preview.
    if (world.path.length) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([2, 7]);
      ctx.beginPath();
      ctx.moveTo(ox + world.player.x * tile, oy + world.player.y * tile);
      for (const cell of world.path) {
        const at = cellToTile(world.maze, cell);
        ctx.lineTo(ox + at.x * tile, oy + at.y * tile);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Chalk marks.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const cell of world.chalkMarks) {
      const at = cellToTile(world.maze, cell);
      const x = ox + at.x * tile, y = oy + at.y * tile, s = tile * 0.34;
      ctx.beginPath();
      ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s);
      ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s);
      ctx.stroke();
    }
  }

  drawFeatures(world, tile, ox, oy, now) {
    const ctx = this.ctx;
    const at = (cell) => {
      const t = cellToTile(world.maze, cell);
      return { x: ox + t.x * tile, y: oy + t.y * tile };
    };
    // Moon gates.
    for (const cell of world.maze.portals) {
      const p = at(cell);
      const seen = world.explored.has(cell);
      ctx.save();
      ctx.globalAlpha = seen ? 1 : 0.35;
      for (let ring = 0; ring < 3; ring++) {
        ctx.strokeStyle = ring % 2 ? '#e9d5ff' : PALETTE.portal;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, tile * (0.72 - ring * 0.18), now * (1.4 + ring * 0.5), now * (1.4 + ring * 0.5) + Math.PI * 1.45);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Thorn traps in dead ends.
    for (const thorn of world.maze.thorns) {
      if (!world.explored.has(thorn.cell)) continue;
      const p = at(thorn.cell);
      ctx.fillStyle = thorn.sprung ? '#57534e' : '#3f6212';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(p.x + i * tile * 0.3 - tile * 0.13, p.y + tile * 0.42);
        ctx.lineTo(p.x + i * tile * 0.3, p.y - tile * 0.5);
        ctx.lineTo(p.x + i * tile * 0.3 + tile * 0.13, p.y + tile * 0.42);
        ctx.closePath(); ctx.fill();
      }
      if (!thorn.sprung) {
        ctx.fillStyle = PALETTE.danger;
        ctx.beginPath(); ctx.arc(p.x, p.y - tile * 0.52, 3.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Oil flasks.
    for (const flask of world.maze.oilFlasks) {
      if (flask.taken || !world.explored.has(flask.cell)) continue;
      const p = at(flask.cell);
      const bob = Math.sin(now * 3 + flask.cell) * 2;
      ctx.fillStyle = '#92400e';
      roundRect(ctx, p.x - tile * 0.24, p.y - tile * 0.1 + bob, tile * 0.48, tile * 0.58, 5); ctx.fill();
      ctx.fillStyle = PALETTE.ember;
      roundRect(ctx, p.x - tile * 0.17, p.y + tile * 0.08 + bob, tile * 0.34, tile * 0.34, 4); ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(p.x - tile * 0.1, p.y - tile * 0.34 + bob, tile * 0.2, tile * 0.26);
    }
    // Ember keys.
    for (const key of world.maze.keys) {
      if (key.taken) continue;
      const p = at(key.cell);
      const seen = world.explored.has(key.cell);
      const bob = Math.sin(now * 2.6 + key.cell * 1.7) * tile * 0.1;
      ctx.save();
      ctx.globalAlpha = seen ? 1 : 0.28;
      const glow = ctx.createRadialGradient(p.x, p.y + bob, 2, p.x, p.y + bob, tile * 1.5);
      glow.addColorStop(0, 'rgba(251,191,36,0.55)');
      glow.addColorStop(1, 'rgba(251,191,36,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y + bob, tile * 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = Math.max(3, tile * 0.2);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(p.x - tile * 0.34, p.y + bob, tile * 0.3, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x - tile * 0.08, p.y + bob);
      ctx.lineTo(p.x + tile * 0.62, p.y + bob);
      ctx.moveTo(p.x + tile * 0.4, p.y + bob);
      ctx.lineTo(p.x + tile * 0.4, p.y + bob + tile * 0.32);
      ctx.moveTo(p.x + tile * 0.62, p.y + bob);
      ctx.lineTo(p.x + tile * 0.62, p.y + bob + tile * 0.42);
      ctx.stroke();
      ctx.restore();
    }
    this.drawExitGate(world, tile, ox, oy, now);
  }

  drawExitGate(world, tile, ox, oy, now) {
    const ctx = this.ctx;
    const t = cellToTile(world.maze, world.maze.exit);
    const x = ox + t.x * tile, y = oy + t.y * tile;
    const open = world.exitOpen;
    const pulse = 0.75 + 0.25 * Math.sin(now * 3.2);
    // Beacon beam so the way out is findable across the grove.
    const beam = ctx.createLinearGradient(x, y - tile * 5.2, x, y);
    beam.addColorStop(0, 'rgba(74,222,128,0)');
    beam.addColorStop(1, `rgba(74,222,128,${0.34 * pulse})`);
    ctx.fillStyle = beam;
    ctx.fillRect(x - tile * 0.42, y - tile * 5.2, tile * 0.84, tile * 5.2);
    const glow = ctx.createRadialGradient(x, y, 2, x, y, tile * 2.3);
    glow.addColorStop(0, open ? 'rgba(74,222,128,0.65)' : 'rgba(251,191,36,0.5)');
    glow.addColorStop(1, 'rgba(74,222,128,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, tile * 2.3, 0, Math.PI * 2); ctx.fill();
    // Stone arch with a glowing doorway.
    ctx.fillStyle = '#334155';
    roundRect(ctx, x - tile * 0.78, y - tile * 0.95, tile * 1.56, tile * 1.9, tile * 0.55); ctx.fill();
    ctx.fillStyle = open ? '#22c55e' : '#78350f';
    roundRect(ctx, x - tile * 0.52, y - tile * 0.72, tile * 1.04, tile * 1.67, tile * 0.42); ctx.fill();
    ctx.fillStyle = open ? '#bbf7d0' : '#f59e0b';
    roundRect(ctx, x - tile * 0.3, y - tile * 0.5, tile * 0.6, tile * 1.45, tile * 0.3); ctx.fill();
    // Key pips under the arch: filled gold = key held (the arch sits in the top row,
    // so anything above it would clip into the header).
    world.maze.keys.forEach((key, i) => {
      const px = x + (i - (world.maze.keys.length - 1) / 2) * tile * 0.42;
      ctx.fillStyle = key.taken ? PALETTE.gold : 'rgba(15,23,42,0.85)';
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, y + tile * 1.28, tile * 0.17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });
    ctx.font = `900 ${Math.max(15, tile * 0.78)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = open ? '#4ade80' : '#fbbf24';
    ctx.strokeStyle = 'rgba(4,11,18,0.85)';
    ctx.lineWidth = 4;
    const label = open ? 'EXIT OPEN' : 'EXIT';
    const labelX = Math.min(x, ox + world.tiles.tw * tile - tile * 1.9);
    const labelY = Math.max(y - tile * 1.3, oy + 20);
    ctx.strokeText(label, labelX, labelY);
    ctx.fillText(label, labelX, labelY);
    if (world.lockedFlash > 0) {
      const missing = world.maze.keys.length - world.keysHeld;
      ctx.font = '800 19px system-ui, sans-serif';
      ctx.fillStyle = '#fca5a5';
      const msg = `LOCKED — ${missing} ember key${missing === 1 ? '' : 's'} missing`;
      ctx.strokeText(msg, x - 90, y + tile * 1.7);
      ctx.fillText(msg, x - 90, y + tile * 1.7);
    }
    ctx.textAlign = 'left';
  }

  drawPlayer(world, tile, ox, oy, now) {
    const ctx = this.ctx;
    const p = world.player;
    const x = ox + p.x * tile, y = oy + p.y * tile;
    const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * tile * 0.1 : Math.sin(now * 2) * 1.2;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(x, y + tile * 0.52, tile * 0.46, tile * 0.18, 0, 0, Math.PI * 2); ctx.fill();
    // Particles (dust, key sparks, portal motes).
    for (const part of world.particles) {
      ctx.globalAlpha = Math.min(1, part.life * 1.6);
      ctx.fillStyle = part.colour;
      ctx.beginPath(); ctx.arc(ox + part.x * tile, oy + part.y * tile, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Cloak.
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.moveTo(x, y - tile * 0.78 - bob);
    ctx.quadraticCurveTo(x + tile * 0.62, y - tile * 0.1 - bob, x + tile * 0.5, y + tile * 0.55);
    ctx.quadraticCurveTo(x, y + tile * 0.72, x - tile * 0.5, y + tile * 0.55);
    ctx.quadraticCurveTo(x - tile * 0.62, y - tile * 0.1 - bob, x, y - tile * 0.78 - bob);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Hood and face, turned toward travel.
    ctx.fillStyle = '#134e4a';
    ctx.beginPath(); ctx.arc(x, y - tile * 0.48 - bob, tile * 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fcd9b8';
    ctx.beginPath();
    ctx.arc(x + p.faceX * tile * 0.1, y - tile * 0.42 - bob + p.faceY * tile * 0.06, tile * 0.27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(x + p.faceX * tile * 0.2 - tile * 0.1, y - tile * 0.44 - bob, 2.2, 0, Math.PI * 2);
    ctx.arc(x + p.faceX * tile * 0.2 + tile * 0.1, y - tile * 0.44 - bob, 2.2, 0, Math.PI * 2);
    ctx.fill();
    // Swinging lantern.
    const swing = Math.sin(p.walkPhase * 0.9) * tile * 0.16;
    const lx = x + tile * 0.66 + swing, ly = y + tile * 0.08 - bob * 0.5;
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x + tile * 0.34, y - tile * 0.05 - bob); ctx.lineTo(lx, ly - tile * 0.3); ctx.stroke();
    ctx.fillStyle = '#451a03';
    roundRect(ctx, lx - tile * 0.2, ly - tile * 0.3, tile * 0.4, tile * 0.56, 5); ctx.fill();
    ctx.fillStyle = world.flareLeft > 0 ? '#fff7cc' : '#fbbf24';
    roundRect(ctx, lx - tile * 0.12, ly - tile * 0.2, tile * 0.24, tile * 0.36, 4); ctx.fill();
  }

  drawFireflies(now) {
    const ctx = this.ctx;
    for (let i = 0; i < 26; i++) {
      const x = MAZE_BOX.x + ((hash2(i, 31) + now * 0.008 * (0.5 + hash2(i, 3))) % 1) * MAZE_BOX.width;
      const y = MAZE_BOX.y + hash2(i, 47) * MAZE_BOX.height + Math.sin(now * 1.3 + i * 2.1) * 9;
      ctx.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(now * 1.7 + i * 1.3));
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.arc(x, y, 2.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawLanternGlow(world, now) {
    const ctx = this.ctx;
    const { tile, ox, oy } = mazeLayout(world);
    const x = ox + world.player.x * tile, y = oy + world.player.y * tile;
    const flicker = 1 + Math.sin(now * 11) * 0.02 + Math.sin(now * 23) * 0.015;
    const radius = tile * (world.revealRadius * 2 + 2.4) * flicker;
    const glow = ctx.createRadialGradient(x, y, tile * 0.5, x, y, radius);
    glow.addColorStop(0, 'rgba(251,191,36,0.20)');
    glow.addColorStop(0.55, 'rgba(251,146,60,0.07)');
    glow.addColorStop(1, 'rgba(4,11,18,0.42)');
    ctx.fillStyle = glow;
    ctx.fillRect(MAZE_BOX.x - 14, MAZE_BOX.y - 14, MAZE_BOX.width + 28, MAZE_BOX.height + 28);
  }

  drawHeader(world) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(13,34,49,0.92)';
    roundRect(ctx, 24, 18, 872, 54, 14); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.fillText('LUMEN GROVE', 44, 55);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(`Grove ${world.levelIndex + 1}/${LEVELS.length} · ${world.level.name}`, 292, 54);
    ctx.textAlign = 'right';
    ctx.fillStyle = world.exitOpen ? '#4ade80' : '#fcd34d';
    ctx.font = '900 20px system-ui, sans-serif';
    const objective = world.exitOpen
      ? 'GATE OPEN — reach the EXIT!'
      : `Find ${world.maze.keys.length - world.keysHeld} more ember key${world.maze.keys.length - world.keysHeld === 1 ? '' : 's'}`;
    ctx.fillText(objective, 876, 54);
    ctx.textAlign = 'left';
  }

  drawHud(world, now) {
    const ctx = this.ctx;
    const { x, y, width, height } = HUD_BOX;
    ctx.fillStyle = 'rgba(13,34,49,0.95)';
    roundRect(ctx, x, y, width, height, 18); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '900 21px system-ui, sans-serif';
    ctx.fillText('LANTERN KEEPER', x + 18, y + 38);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText('Map fills as you explore', x + 18, y + 62);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '900 21px system-ui, sans-serif';
    ctx.fillText(`${world.mapPercent}%`, x + width - 18, y + 62);
    ctx.textAlign = 'left';
    this.drawMinimap(world, now);

    const stat = (label, value, sx, sy, colour = PALETTE.ink) => {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.fillText(label, sx, sy);
      ctx.fillStyle = colour;
      ctx.font = '900 31px system-ui, sans-serif';
      ctx.fillText(value, sx, sy + 34);
    };
    stat('TIME', formatClock(world.clock), x + 18, 332, world.penalty > 0 ? '#fca5a5' : PALETTE.ink);
    stat('STEPS', String(world.steps), x + 176, 332);
    stat('SCORE', String(world.totalScore), x + 18, 404, PALETTE.gold);
    stat('PAR', formatClock(world.level.par), x + 176, 404, PALETTE.muted);
    if (world.penalty > 0) {
      ctx.fillStyle = '#fca5a5';
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.fillText(`+${world.penalty}s thorn penalty`, x + 18, 452);
    }

    // Ember keys row.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText('EMBER KEYS', x + 18, 478);
    world.maze.keys.forEach((key, i) => {
      const kx = x + 128 + i * 34, ky = 470;
      ctx.strokeStyle = key.taken ? PALETTE.gold : 'rgba(159,195,201,0.45)';
      ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(kx, ky, 8, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(kx + 8, ky); ctx.lineTo(kx + 22, ky);
      ctx.moveTo(kx + 17, ky); ctx.lineTo(kx + 17, ky + 8);
      ctx.stroke();
    });
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${world.keysHeld}/${world.maze.keys.length}`, x + width - 18, 478);
    ctx.textAlign = 'left';

    // Lantern oil bar.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText('LANTERN OIL', x + 18, 510);
    ctx.fillStyle = '#122f42';
    roundRect(ctx, x + 18, 518, width - 36, 18, 9); ctx.fill();
    const oilFraction = Math.max(0, world.oil / 100);
    ctx.fillStyle = oilFraction < 0.22 ? PALETTE.danger : oilFraction < 0.45 ? PALETTE.ember : PALETTE.gold;
    if (oilFraction > 0.01) {
      roundRect(ctx, x + 18, 518, (width - 36) * oilFraction, 18, 9); ctx.fill();
    }
    ctx.fillStyle = '#08131c';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.fillText(`${Math.round(world.oil)}`, x + 26, 532);

    // Objective / tip box.
    ctx.fillStyle = 'rgba(251,191,36,0.10)';
    roundRect(ctx, x + 18, 548, width - 36, 46, 10); ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 15.5px system-ui, sans-serif';
    const tip = world.exitOpen
      ? 'The gate is open. Follow the green beacon to the EXIT arch.'
      : 'Dead ends hide keys — and thorns. A wrong turn costs time and oil.';
    wrapText(ctx, tip, x + 30, 568, width - 60, 19);

    // Tool buttons (also clickable).
    const button = (rect, title, sub, ready) => {
      ctx.fillStyle = ready ? '#14532d' : '#122f42';
      roundRect(ctx, rect.x, rect.y, rect.width, rect.height, 12); ctx.fill();
      ctx.strokeStyle = ready ? '#4ade80' : PALETTE.panelEdge;
      ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = PALETTE.ink;
      ctx.font = '900 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(title, rect.x + rect.width / 2, rect.y + 24);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText(sub, rect.x + rect.width / 2, rect.y + 43);
      ctx.textAlign = 'left';
    };
    button(FLARE_BUTTON, world.flareLeft > 0 ? `FLARE ${world.flareLeft.toFixed(0)}s` : 'SPACE · FLARE',
      'reveal fog · 12 oil', world.oil > 16 && world.flareLeft <= 0);
    button(CHALK_BUTTON, `C · CHALK ×${world.chalkLeft}`, 'mark a junction', world.chalkLeft > 0);

    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 14px system-ui, sans-serif';
    wrapText(ctx, 'WASD / arrows walk · click a corridor to path-walk · P pause · R restart · M mute',
      x + 18, 692, width - 36, 20);
    ctx.fillStyle = 'rgba(159,195,201,0.75)';
    ctx.font = '600 13px system-ui, sans-serif';
    wrapText(ctx, 'Golden thread = your route. White ✕ = chalk. Purple rings = moon gates.',
      x + 18, 738, width - 36, 19);
  }

  drawMinimap(world, now) {
    const ctx = this.ctx;
    const { cols, rows } = world.maze;
    ctx.fillStyle = '#081c28';
    roundRect(ctx, MINIMAP.x, MINIMAP.y, MINIMAP.width, MINIMAP.height, 12); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
    const cell = Math.min((MINIMAP.width - 16) / cols, (MINIMAP.height - 16) / rows);
    const ox = MINIMAP.x + (MINIMAP.width - cell * cols) / 2;
    const oy = MINIMAP.y + (MINIMAP.height - cell * rows) / 2;
    for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
      const index = cy * cols + cx;
      if (!world.explored.has(index)) continue;
      ctx.fillStyle = '#e8d8ae';
      ctx.fillRect(ox + cx * cell + 0.5, oy + cy * cell + 0.5, cell - 1, cell - 1);
      // Corridor links to explored neighbours.
      ctx.fillStyle = '#cbb27e';
      const walls = world.maze.walls[index];
      if (!(walls & 2) && cx + 1 < cols) ctx.fillRect(ox + (cx + 1) * cell - 1.5, oy + cy * cell + cell * 0.3, 3, cell * 0.4);
      if (!(walls & 4) && cy + 1 < rows) ctx.fillRect(ox + cx * cell + cell * 0.3, oy + (cy + 1) * cell - 1.5, cell * 0.4, 3);
    }
    const dot = (cellIndex, colour, radius) => {
      const { x: cx, y: cy } = cellXY(world.maze, cellIndex);
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, radius, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const mark of world.chalkMarks) dot(mark, '#ffffff', 3);
    for (const key of world.maze.keys) if (!key.taken && world.explored.has(key.cell)) dot(key.cell, PALETTE.gold, 4.5);
    for (const portal of world.maze.portals) if (world.explored.has(portal)) dot(portal, PALETTE.portal, 4.5);
    // Exit always beacons on the map edge of knowledge: shown once explored, else a faint marker.
    dot(world.maze.exit, world.explored.has(world.maze.exit) ? '#4ade80' : 'rgba(74,222,128,0.45)', 5.5);
    const { x: ex, y: ey } = cellXY(world.maze, world.maze.exit);
    ctx.fillStyle = '#4ade80';
    ctx.font = '900 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', ox + (ex + 0.5) * cell, ey === 0 ? oy + cell + 13 : oy + ey * cell - 3);
    ctx.textAlign = 'left';
    // Player pulse.
    const pulse = 5 + Math.sin(now * 5) * 1.6;
    dot(world.cell, '#0f766e', pulse + 2.5);
    dot(world.cell, '#ffffff', pulse);
  }

  drawTitle(world, now) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(4,11,18,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const px = 70, py = 120, pw = 640, ph = 560;
    ctx.fillStyle = 'rgba(9,28,40,0.96)';
    roundRect(ctx, px, py, pw, ph, 24); ctx.fill();
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '900 68px system-ui, sans-serif';
    ctx.fillText('LUMEN GROVE', px + pw / 2, py + 92);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText('The Lantern Maze', px + pw / 2, py + 132);
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    const lines = [
      'Five hedge groves. One lantern. Every ember key,',
      'then out through the glowing gate — before the oil dies.',
      '',
      'WASD / arrows — walk      Click — path-walk there',
      'SPACE — flare the fog (12 oil)      C — chalk a junction',
      'Thorn dead ends sting: +4s and lost oil.',
      'The map fills as you explore. The golden thread',
      'remembers every wrong turn you took.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, px + pw / 2, py + 190 + i * 32));
    ctx.fillStyle = '#4ade80';
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.globalAlpha = 0.72 + 0.28 * Math.sin(now * 3.4);
    ctx.fillText('Press ENTER or click to begin', px + pw / 2, py + ph - 42);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  drawBanner(title, sub) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(4,11,18,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = 'rgba(9,28,40,0.97)';
    roundRect(ctx, 290, 300, 700, 200, 24); ctx.fill();
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.fillText(title, 640, 382);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '600 20px system-ui, sans-serif';
    wrapText(ctx, sub, 640 - ctx.measureText(sub).width / 2 > 330 ? 640 : 640, 432, 620, 26);
    ctx.textAlign = 'left';
  }

  drawClear(world) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(4,11,18,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = 'rgba(9,28,40,0.97)';
    roundRect(ctx, 300, 190, 680, 420, 24); ctx.fill();
    ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 3; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#4ade80';
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.fillText('GROVE CLEARED!', 640, 272);
    ctx.font = '900 64px system-ui, sans-serif';
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < (world.stars || 1) ? PALETTE.gold : 'rgba(159,195,201,0.3)';
      ctx.fillText('★', 560 + i * 80, 352);
    }
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '700 25px system-ui, sans-serif';
    ctx.fillText(`${world.level.name} · Time ${formatClock(world.clock)} · Steps ${world.steps}`, 640, 412);
    ctx.fillText(`Map explored ${world.mapPercent}% · Oil left ${Math.round(world.oil)}`, 640, 452);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText(`+${world.levelScore || 0}   ·   Score ${world.totalScore}`, 640, 506);
    ctx.fillStyle = '#4ade80';
    ctx.font = '900 24px system-ui, sans-serif';
    const next = LEVELS[world.levelIndex + 1];
    ctx.fillText(next ? `ENTER — next grove: ${next.name}` : 'ENTER — finish the run', 640, 566);
    ctx.textAlign = 'left';
  }

  drawWin(world) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(4,11,18,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = 'rgba(9,28,40,0.97)';
    roundRect(ctx, 280, 170, 720, 460, 24); ctx.fill();
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '900 56px system-ui, sans-serif';
    ctx.fillText('THE GROVE IS LIT!', 640, 262);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText('All five groves cleared. The lantern keeper walks home.', 640, 316);
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.fillText(`Total time ${formatClock(world.totalTime)} · Steps ${world.totalSteps}`, 640, 392);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillText(`FINAL SCORE ${world.totalScore}`, 640, 468);
    ctx.fillStyle = '#4ade80';
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.fillText('Press ENTER to walk the groves again', 640, 552);
    ctx.textAlign = 'left';
  }
}
