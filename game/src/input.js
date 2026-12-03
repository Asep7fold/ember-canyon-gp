// input.js — keyboard and mouse state for the player car and the menus.
// Arrows or WASD drive, Space is the handbrake, Enter/click confirms, R restarts.

export class Input {
  constructor(canvas) {
    this.up = false;
    this.down = false;
    this.left = false;
    this.right = false;
    this.handbrake = false;
    this.confirmPressed = false; // edge-triggered: set on keydown/click, read by the race
    this.restartPressed = false;
    const down = (code) => {
      if (code === 'ArrowUp' || code === 'KeyW') this.up = true;
      if (code === 'ArrowDown' || code === 'KeyS') this.down = true;
      if (code === 'ArrowLeft' || code === 'KeyA') this.left = true;
      if (code === 'ArrowRight' || code === 'KeyD') this.right = true;
      if (code === 'Space') this.handbrake = true;
    };
    const up = (code) => {
      if (code === 'ArrowUp' || code === 'KeyW') this.up = false;
      if (code === 'ArrowDown' || code === 'KeyS') this.down = false;
      if (code === 'ArrowLeft' || code === 'KeyA') this.left = false;
      if (code === 'ArrowRight' || code === 'KeyD') this.right = false;
      if (code === 'Space') this.handbrake = false;
    };
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat && e.code === 'Enter') this.confirmPressed = true;
      if (!e.repeat && e.code === 'KeyR') this.restartPressed = true;
      down(e.code);
    });
    window.addEventListener('keyup', (e) => up(e.code));
    canvas.addEventListener('pointerdown', () => { this.confirmPressed = true; });
  }

  // Reads and clears an edge-triggered flag so one press fires exactly once.
  take(flag) {
    const value = this[flag];
    this[flag] = false;
    return value;
  }

  steerAxis() {
    return (this.right ? 1 : 0) - (this.left ? 1 : 0);
  }
}
