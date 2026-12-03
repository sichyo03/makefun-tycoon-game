// Where everything sits on the 1280x720 canvas: the HUD strip, the 5x3 plot of
// buildable slots, the gate guests enter through, the queue spots in front of each
// stall, and the side panel. Renderer, customers and input all read these numbers
// so a click, a queue and a drawing always agree.
import { PLOT } from './config.js';

export const HUD = { x: 0, y: 0, w: 1280, h: 56 };
export const PLOT_AREA = { x: 24, y: 72, w: 832, h: 576 };
export const PANEL = { x: 872, y: 72, w: 384, h: 576 };
export const BANNER = { x: 24, y: 656, w: 832, h: 48 };

const SLOT_W = 152;
const SLOT_H = 168;
const GAP_X = (PLOT_AREA.w - PLOT.cols * SLOT_W) / (PLOT.cols - 1);
const GAP_Y = (PLOT_AREA.h - PLOT.rows * SLOT_H) / (PLOT.rows - 1);

/** The rectangle of buildable slot `index` (row-major, 0..14). */
export function slotRect(index) {
  const col = index % PLOT.cols;
  const row = Math.floor(index / PLOT.cols);
  return {
    x: PLOT_AREA.x + col * (SLOT_W + GAP_X),
    y: PLOT_AREA.y + row * (SLOT_H + GAP_Y),
    w: SLOT_W,
    h: SLOT_H,
  };
}

/** The centre of a slot, where its building stands. */
export function slotCentre(index) {
  const r = slotRect(index);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/** The gate at the bottom of the lane where guests arrive and leave. */
export const GATE = { x: PLOT_AREA.x + PLOT_AREA.w / 2, y: PLOT_AREA.y + PLOT_AREA.h + 26 };

/** The rival cart's pitch at the right-hand end of the gate strip. */
export const RIVAL_PITCH = { x: PLOT_AREA.x + PLOT_AREA.w - 196, y: PLOT_AREA.y + PLOT_AREA.h + 2, w: 188, h: 26 };
/** Where a defecting guest stands to buy from the rival instead. */
export const RIVAL_SPOT = { x: RIVAL_PITCH.x + RIVAL_PITCH.w / 2, y: RIVAL_PITCH.y + 30 };

/** How many guests can queue in front of one stall. */
export const QUEUE_MAX = 5;

/** The standing spot of the guest at queue position `place` (0 = at the counter). */
export function queueSpot(index, place) {
  const r = slotRect(index);
  return { x: r.x + r.w / 2, y: r.y + r.h + 14 + place * 17 };
}

/** The counter point of a stall, where the served guest stands. */
export function counterSpot(index) {
  const r = slotRect(index);
  return { x: r.x + r.w / 2, y: r.y + r.h - 6 };
}

/** Which slot contains canvas point (x, y), or -1. */
export function slotAt(x, y) {
  for (let i = 0; i < PLOT.slots; i += 1) {
    const r = slotRect(i);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
  }
  return -1;
}
