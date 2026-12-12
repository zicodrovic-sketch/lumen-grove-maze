// Keyboard and mouse: WASD/arrows to walk, click a corridor to path-walk there,
// Space flare, C chalk, P pause, R restart, M mute, Enter confirm.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_FLARE = 4;
export const ACTION_CHALK = 8;
export const ACTION_RESTART = 16;
export const ACTION_MUTE = 32;

export class Input {
  constructor(canvas, onClickPoint) {
    this.keys = new Set();
    this.actions = 0;
    this.onClickPoint = onClickPoint;
    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
      if (event.repeat) return;
      this.keys.add(key);
      if (key === 'enter') this.actions |= ACTION_CONFIRM;
      if (key === 'p' || key === 'escape') this.actions |= ACTION_PAUSE;
      if (key === ' ') this.actions |= ACTION_FLARE;
      if (key === 'c' || key === 'x') this.actions |= ACTION_CHALK;
      if (key === 'r') this.actions |= ACTION_RESTART;
      if (key === 'm') this.actions |= ACTION_MUTE;
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.key.toLowerCase()));
    canvas.addEventListener('pointerdown', (event) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * 1280;
      const y = ((event.clientY - rect.top) / rect.height) * 800;
      this.onClickPoint(x, y, event.button === 2);
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  direction() {
    const k = this.keys;
    return {
      x: (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0),
      y: (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0),
    };
  }

  takeActions() {
    const taken = this.actions;
    this.actions = 0;
    return taken;
  }
}
