// Mouse and keyboard, translated into a small event queue the main loop drains:
// clicks arrive in canvas coordinates (the canvas is scaled to the window, so the
// mapping is undone here), keys arrive as names. All meaning — what a click on a
// slot or a "3" key does — lives in main.js with the ui state.
import { VIEW } from './config.js';

/** Attach listeners to `canvas` and the window; returns the event queue reader. */
export function createInput(canvas) {
  const queue = [];

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    const p = canvasPoint(event);
    queue.push({ type: 'click', x: p.x, y: p.y });
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) event.preventDefault();
    queue.push({ type: 'key', key });
  });

  return {
    /** Drain and return every queued event. */
    takeEvents() {
      return queue.splice(0, queue.length);
    },
  };
}

/** True when point (x, y) falls inside rectangle r. */
export function inside(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
