// The four screenshot scenes behind ?shot=cover|plot|staff|profit. Each one builds
// a real market with the game's own actions (build, hire, assign, restock), then
// plays the simulation forward for a fixed number of steps, so the frame is what a
// short game really looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_PROFIT, SCREEN_TITLE } from './render.js';
import { EVENT_DAY_END, assign, build, hire, nextDay, restock, stepWorld } from './world.js';

/** Build the showcase market: every building type, staffed and stocked. */
function buildShowcase(state) {
  state.money += 2400; // staged scene: a market a few good days in
  const plan = [
    [0, 'snack'], [1, 'noodle'], [2, 'drink'], [3, 'dessert'], [4, 'lantern'],
    [5, 'seating'], [6, 'snack'], [7, 'noodle'], [8, 'drink'], [9, 'shed'],
    [11, 'dessert'], [13, 'seating'],
  ];
  for (const [index, type] of plan) build(state, index, type);
  for (let i = 0; i < 4; i += 1) hire(state);
  assign(state, 0, 1);
  assign(state, 1, 7);
  assign(state, 2, 0);
  assign(state, 3, 3);
  for (const [index] of plan) {
    restock(state, index);
    restock(state, index);
  }
}

/** Run the world forward `seconds` of game time. */
function runFor(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepWorld(world, STEP);
}

/**
 * Stage the named scene in `world` and return the screen and panel state to draw.
 * Any unknown name stages the cover.
 */
export function stageShot(name, world) {
  const { state } = world;
  buildShowcase(state);
  if (name === 'plot') {
    runFor(world, 16);
    return { screen: SCREEN_PLAY, ui: { selected: 10, panel: 'build', cursor: 10, message: '', speed: 1 } };
  }
  if (name === 'staff') {
    runFor(world, 30);
    return { screen: SCREEN_PLAY, ui: { selected: 1, panel: 'staff', cursor: 1, message: '', speed: 1 } };
  }
  if (name === 'profit') {
    // Day 1 builds the showcase; the ledger shown is day 2's pure trading result.
    for (let i = 0; i < 60 * 130; i += 1) {
      if (stepWorld(world, STEP) & EVENT_DAY_END) break;
    }
    nextDay(state, world.rng);
    for (let i = 0; i < 60 * 130; i += 1) {
      if (stepWorld(world, STEP) & EVENT_DAY_END) break;
    }
    return { screen: SCREEN_PROFIT, ui: { selected: -1, panel: 'ledger', cursor: 0, message: '', speed: 1 } };
  }
  runFor(world, 38);
  return { screen: SCREEN_TITLE, ui: { selected: -1, panel: 'build', cursor: 0, message: '', speed: 1 } };
}
