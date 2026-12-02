// input.js — keyboard state, read fresh every frame. Arrow keys and WASD
// both drive; Space is the handbrake, P pauses, M mutes, Enter starts,
// R restarts, 1/2/3 pick a car on the title screen.

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set(); // keys hit since the last frame was consumed
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    window.addEventListener('blur', () => this.keys.clear());
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  wasPressed(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  endFrame() {
    this.pressed.clear();
  }

  // Player driving controls for this frame.
  driveControls() {
    return {
      throttle: this.down('ArrowUp', 'w') ? 1 : 0,
      brake: this.down('ArrowDown', 's') ? 1 : 0,
      steer: (this.down('ArrowLeft', 'a') ? -1 : 0) + (this.down('ArrowRight', 'd') ? 1 : 0),
      handbrake: this.down(' '),
    };
  }
}
