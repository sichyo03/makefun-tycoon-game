// The four screenshot scenes behind ?shot=cover|plot|staff|profit. Each one builds
// a real market with the game's own actions (build, hire, assign, restock), then
// plays the simulation forward for a fixed number of steps, so the frame is what a
// short game really looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_PROFIT, SCREEN_TITLE } from './render.js';
import {
  EVENT_DAY_END, adjustPrice, assign, build, hire, nextDay, restock, setContract,
  setEdict, stepWorld, toggleLoan, upgrade,
} from './world.js';

/** Build the showcase market: every building type, staffed and stocked. */
function buildShowcase(state) {
  state.money += 2726; // staged scene: a market a few good days in (incl. the Lv3 refit below)
  toggleLoan(state); // the showcase market borrowed early to build; interest shows nightly
  const plan = [
    [0, 'snack'], [1, 'noodle'], [2, 'drink'], [3, 'dessert'], [4, 'lantern'],
    [5, 'seating'], [6, 'grill'], [7, 'drink'], [8, 'coffee'], [9, 'shed'],
    [11, 'dessert'], [12, 'fruit'], [13, 'seating'],
  ];
  for (const [index, type] of plan) build(state, index, type);
  // A market a few good days in has spent on itself: the noodle kitchen and
  // the drink cart are three tiers up (their panels still offer the Lv4
  // refit), and desserts repriced.
  upgrade(state, 1);
  upgrade(state, 1);
  upgrade(state, 2);
  upgrade(state, 2);
  adjustPrice(state, 3, 2);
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

/** Run until the current day settles. */
function runDay(world) {
  for (let i = 0; i < 60 * 130; i += 1) {
    if (stepWorld(world, STEP) & EVENT_DAY_END) break;
  }
}

/**
 * Run a critic night until the reviewer has walked into the lane and a fresh
 * coin is in the air, so the frame shows the critic mid-review with a sale
 * landing around them (a stale floater would have faded to invisibility).
 */
function runToCritic(world) {
  const { state } = world;
  for (let i = 0; i < 60 * 120; i += 1) {
    stepWorld(world, STEP);
    const critic = state.customers.find((g) => g.critic);
    const freshCoin = state.floaters.some((f) => f.t < 0.5 && f.text.startsWith('+'));
    if (critic && critic.y < 600 && freshCoin) break;
    if (!state.dayOpen) break;
  }
}

/**
 * Stage the named scene in `world` and return the screen and panel state to draw.
 * Any unknown name stages the cover.
 */
export function stageShot(name, world) {
  const { state } = world;
  buildShowcase(state);
  if (name === 'plot') {
    // Day 3 is a critic night, staged in the rain: the build menu (all 10 types
    // with costs) beside a live lane with the reviewer in it, coins landing and
    // rain streaking over the stalls. The Lantern Season runs on Fresh Supply,
    // named in the banner beside tonight's edict.
    setContract(state, 'fresh-supply');
    runDay(world);
    nextDay(state, world.rng);
    runDay(world);
    nextDay(state, world.rng);
    state.weather = 'rain'; // staged sky, like the staged starting cash
    // Tonight's edict answers the rain: Dry-Tables Drive (on offer Day 3)
    // doubles the dry-seating patience bonus, named in the banner.
    setEdict(state, 'dry-tables');
    // Staged rival, like the staged sky: the cart undercuts the trend dish by
    // $2 so the frame shows the pressure (and any defectors) beside the critic.
    const trendPrices = state.slots.filter((s) => s && s.type === state.trend).map((s) => s.price);
    state.rival = { type: state.trend, price: Math.max(1, Math.min(...trendPrices) - 2) };
    runToCritic(world);
    return { screen: SCREEN_PLAY, ui: { selected: 10, panel: 'build', cursor: 10, message: '', speed: 1, sound: true } };
  }
  if (name === 'staff') {
    // Day 1 under the Lantern Bonus edict (on offer today) and the season's
    // Fresh Supply contract, both named in the banner.
    setEdict(state, 'lantern-bonus');
    setContract(state, 'fresh-supply');
    runFor(world, 30);
    return { screen: SCREEN_PLAY, ui: { selected: 1, panel: 'staff', cursor: 1, message: '', speed: 1, sound: true } };
  }
  if (name === 'profit') {
    // Day 1 builds the showcase; the ledger shown is day 12's — a critic night
    // in the Monsoon Season, so the profit page carries a different season
    // (and sky) from the Lantern-Season cover and plot frames. The Lantern
    // Season runs on Fresh Supply; the Monsoon re-signs Bulk Supply (cheap
    // stock behind the shed), named on the profit page.
    setContract(state, 'fresh-supply');
    for (let d = 0; d < 12; d += 1) {
      if (d === 10) setContract(state, 'bulk-supply'); // Day 11: Monsoon season, new deal
      if (d === 11) setEdict(state, 'hawker-licence'); // Day 12 offer: hawkers pull harder
      runDay(world);
      if (d < 11) nextDay(state, world.rng);
    }
    return { screen: SCREEN_PROFIT, ui: { selected: -1, panel: 'ledger', cursor: 0, message: '', speed: 1, sound: true } };
  }
  // Cover: Day 1 under the Lantern Bonus edict (on offer today) and the
  // season's Fresh Supply contract, both named in the banner. The Drink Cart
  // (Lv 3, paired both sides) is selected so its
  // building panel — price, fair-price guide, stock, queue, today's takings,
  // synergy, Price ± / Restock / Upgrade controls — stands crisp beside the
  // title card: the price/upgrade interaction in the first frame. Run 41 s
  // so two paid coins are in flight to the money counter above the card.
  setEdict(state, 'lantern-bonus');
  setContract(state, 'fresh-supply');
  runFor(world, 41);
  return { screen: SCREEN_TITLE, ui: { selected: 2, panel: 'building', cursor: 2, message: '', speed: 1, sound: true } };
}
