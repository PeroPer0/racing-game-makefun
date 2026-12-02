// input.js — keyboard state for driving, plus the keys the menus use.
// Mouse clicks are handled by the buttons in index.html itself.

const KEYS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'handbrake',
  ShiftLeft: 'nitro',
  ShiftRight: 'nitro',
};

export class Input {
  constructor() {
    this.held = new Set();
    this.pressed = new Set(); // edge-triggered, consumed by readPressed
    this.onKey = (e) => {
      const action = KEYS[e.code];
      if (action) {
        e.preventDefault();
        if (!e.repeat) this.pressed.add(action);
        this.held.add(action);
      }
      if (e.code === 'KeyP' && !e.repeat) this.pressed.add('pause');
      if (e.code === 'KeyR' && !e.repeat) this.pressed.add('restart');
      if (e.code === 'KeyM' && !e.repeat) this.pressed.add('mute');
      if (e.code === 'Enter' && !e.repeat) this.pressed.add('confirm');
    };
    this.onKeyUp = (e) => {
      const action = KEYS[e.code];
      if (action) this.held.delete(action);
    };
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', () => this.held.clear());
  }

  driveInput() {
    return {
      throttle: this.held.has('up') ? 1 : 0,
      brake: this.held.has('down') ? 1 : 0,
      steer: (this.held.has('left') ? -1 : 0) + (this.held.has('right') ? 1 : 0),
      handbrake: this.held.has('handbrake'),
      nitro: this.held.has('nitro'),
    };
  }

  readPressed(action) {
    if (this.pressed.has(action)) {
      this.pressed.delete(action);
      return true;
    }
    return false;
  }

  clearPressed() {
    this.pressed.clear();
  }
}
