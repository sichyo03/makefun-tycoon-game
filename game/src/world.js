// The whole market in one state object, plus the player's actions on it: build,
// upgrade, demolish, restock, set prices, hire and assign staff, pick tonight's
// edict and the season's supplier contract. The day clock runs
// 17:00 to 23:00; at close the economy settles the day and the profit screen opens.
// Each day start also rolls the forecast outlook ahead (tomorrow in full, plus
// the four nights after it: event, trend, weather and the rival cart's dish and
// price), so today's stock, prices and staffing can be planned against the
// coming week's crowds, skies and undercuts. Weather is rolled with its own
// day's season weights, so the outlook stays exact across a season turn.
// No DOM here — the renderer only reads this state.
import {
  BUILDINGS, CONTRACT_IDS, CRITIC_AT, CRITIC_EVERY, DAY_END_HOUR, DAY_SECONDS,
  DAY_START_HOUR,
  DEMOLISH_REFUND, EVENT_IDS, LEVEL_CAPACITY, LOAN_AMOUNT, MAX_LEVEL, MAX_STAFF, OUTLOOK_NIGHTS, PLOT,
  RESTOCK_BATCH, RIVAL_FROM_DAY, RIVAL_PRICE_MIN_FACTOR, RIVAL_PRICE_SPAN,
  SEASONS, SHED_CAPACITY_BONUS, STAFF_ROLE_IDS, START_MONEY,
  TREND_TYPES, UPGRADE_COST_RATE, WEATHERS, WEATHER_IDS, seasonForDay,
} from './config.js';
import {
  attractiveness, contractOf, countSupport, edictOf, edictOffersForDay,
  emptyKindCounts, settleDay,
} from './economy.js';
import { BASE_SPAWN_RATE, makeCritic, makeCustomer, stepCustomers } from './customers.js';

/** Event flags a step can return to the main loop. */
export const EVENT_DAY_END = 1;
export const EVENT_BANKRUPT = 2;

const STAFF_NAMES = ['Ayu', 'Bima', 'Citra', 'Dimas', 'Eka', 'Fajar'];

/** A fresh market: empty plot, starting cash, day 1 about to open. */
export function createWorld(rng) {
  const state = {
    money: START_MONEY,
    day: 1,
    clock: 0, // seconds into the day, 0..DAY_SECONDS
    slots: new Array(PLOT.slots).fill(null),
    customers: [],
    staff: [],
    floaters: [],
    reputation: 0.5,
    event: 'none',
    trend: 'snack',
    weather: 'clear',
    rival: null,
    edict: null,
    contract: null,
    contractSeason: null,
    loan: 0, // bank loan outstanding; interest settles nightly (economy.js)
    forecast: { event: 'none', trend: 'snack', weather: 'clear', rival: null },
    outlook: [], // the nights after tomorrow, rolled ahead (day+2 .. day+OUTLOOK_NIGHTS)
    critic: { tonight: false, arrived: false, stars: 0, lastStars: 0, stallName: '' },
    spawnTimer: 0,
    today: { revenue: 0, tips: 0, restock: 0, build: 0, served: 0, lost: 0, kinds: emptyKindCounts(), rivalLost: 0, rivalLostValue: 0 },
    totals: { revenue: 0, tips: 0, served: 0, lost: 0, rivalLost: 0 },
    ledger: [],
    lastLedger: null,
    dayOpen: false,
    notices: [],
  };
  rollDay(state, rng);
  return { state, rng };
}

/** True on critic nights: every third evening the reviewer walks the lane. */
export function isCriticNight(state) {
  return state.day % CRITIC_EVERY === 0;
}

/** True when tomorrow is a critic night, for the forecast warning. */
export function forecastIsCriticNight(state) {
  return (state.day + 1) % CRITIC_EVERY === 0;
}

/** Roll one night's event and trend dish (the unit the forecast queues ahead). */
export function rollEventTrend(rng) {
  const event = rng.chance(0.55) ? rng.pick(EVENT_IDS.filter((e) => e !== 'none')) : 'none';
  const trend = rng.pick(TREND_TYPES);
  return { event, trend };
}

/**
 * Roll one night's weather with its day's season weights: the Lantern weeks
 * are mostly clear, the Monsoon rains often, the Festival finish runs hot.
 */
export function rollWeather(rng, day = 1) {
  const weights = SEASONS[seasonForDay(day)].weatherWeights;
  let roll = rng.next();
  for (const id of WEATHER_IDS) {
    roll -= weights[id] ?? 0;
    if (roll < 0) return id;
  }
  return 'clear';
}

/**
 * Roll the rival cart's offer for `day`: one dish at its own price (0.70x to
 * 1.15x the dish's base price), or null before the rival opens. Rolled a day
 * ahead with the rest of the night, so the forecast names tomorrow's undercut
 * exactly and tonight's prices can answer it.
 */
export function rollRival(rng, day = 1) {
  if (day < RIVAL_FROM_DAY) return null;
  const type = rng.pick(TREND_TYPES);
  const factor = RIVAL_PRICE_MIN_FACTOR + rng.next() * RIVAL_PRICE_SPAN;
  const price = Math.max(1, Math.round(BUILDINGS[type].price * factor));
  return { type, price };
}

/** Roll a whole night ahead for `day`: event, trend dish, weather and rival. */
export function rollNight(rng, day = 1) {
  return { ...rollEventTrend(rng), weather: rollWeather(rng, day), rival: rollRival(rng, day) };
}

/**
 * Open the gates for today and roll the forecast outlook ahead. With
 * `useForecast` today is yesterday's forecast come true (the outlook is exact —
 * event, trend, weather and rival alike); tomorrow then steps up from the
 * outlook queue and a fresh night rolls in at the far end. Day 1 rolls today,
 * tomorrow and the whole outlook fresh.
 */
export function rollDay(state, rng, useForecast = false) {
  const today = useForecast && state.forecast ? state.forecast : rollNight(rng, state.day);
  state.event = today.event;
  state.trend = today.trend;
  state.weather = today.weather ?? 'clear';
  state.rival = today.rival ?? null;
  if (useForecast && state.outlook && state.outlook.length > 0) {
    state.forecast = state.outlook.shift();
    state.outlook.push(rollNight(rng, state.day + OUTLOOK_NIGHTS));
  } else {
    state.forecast = rollNight(rng, state.day + 1);
    state.outlook = [];
    for (let d = 2; d <= OUTLOOK_NIGHTS; d += 1) state.outlook.push(rollNight(rng, state.day + d));
  }
  state.edict = null; // a fresh morning: yesterday's edict lapses, pick anew
  state.critic.tonight = isCriticNight(state);
  state.critic.arrived = false;
  state.critic.stars = 0;
  state.critic.stallName = '';
  state.clock = 0;
  state.spawnTimer = 0.4;
  state.dayOpen = true;
  const season = SEASONS[seasonForDay(state.day)];
  const tomorrowSeason = SEASONS[seasonForDay(state.day + 1)];
  const rivalNote = state.rival ? ` — rival sells ${BUILDINGS[state.rival.type].name} at $${state.rival.price}` : '';
  const rivalTomorrow = state.forecast.rival ? `, rival ${BUILDINGS[state.forecast.rival.type].name} $${state.forecast.rival.price}` : '';
  state.notices.push(`Day ${state.day} (${season.name}): ${WEATHERS[state.weather].name}, ${state.event === 'none' ? 'a calm evening' : state.event} — trend: ${BUILDINGS[state.trend].name}${state.critic.tonight ? ' — critic night' : ''}${rivalNote} — tomorrow (${tomorrowSeason.name}): ${WEATHERS[state.forecast.weather].name}, ${state.forecast.event === 'none' ? 'calm' : state.forecast.event}, trend ${BUILDINGS[state.forecast.trend].name}${rivalTomorrow}`);
}

/**
 * Set tonight's edict: one of today's three offers, or null for none. Returns
 * false for an edict not on offer today (the offers rotate by day, so the
 * choice is made against tonight's forecast, not once for the whole run).
 */
export function setEdict(state, id) {
  if (id === null || id === undefined) {
    state.edict = null;
    return true;
  }
  if (!edictOffersForDay(state.day).some((e) => e.id === id)) return false;
  state.edict = id;
  return true;
}

/** Cycle tonight's edict: none, then each of today's offers in turn, then none. */
export function cycleEdict(state) {
  const options = [null, ...edictOffersForDay(state.day).map((e) => e.id)];
  const at = options.indexOf(state.edict ?? null);
  state.edict = options[(at + 1) % options.length];
  return state.edict;
}

/**
 * Sign this season's supplier contract: one of the three deals, or null for
 * spot prices. The deal runs until the season turns (contractOf lapses it
 * there), so the pick commits the season ahead, not just tonight. Returns
 * false for an unknown contract id.
 */
export function setContract(state, id) {
  if (id === null || id === undefined) {
    state.contract = null;
    state.contractSeason = null;
    return true;
  }
  if (!CONTRACT_IDS.includes(id)) return false;
  state.contract = id;
  state.contractSeason = seasonForDay(state.day);
  return true;
}

/** Cycle the season contract: none, then each deal in turn, then none. */
export function cycleContract(state) {
  const options = [null, ...CONTRACT_IDS];
  const current = contractOf(state).id ?? null;
  const at = options.indexOf(current);
  return setContract(state, options[(at + 1) % options.length]) ? state.contract : null;
}

/**
 * Bank loan (L key): borrow LOAN_AMOUNT once, or repay it in full when the
 * till covers it. Interest settles every night in settleDay and net worth
 * counts the debt, so borrowed cash can build early but never fakes the goal.
 * Returns 'borrowed', 'repaid', or false when repayment is not yet affordable.
 */
export function toggleLoan(state) {
  if (!state.loan) {
    state.loan = LOAN_AMOUNT;
    state.money += LOAN_AMOUNT;
    return 'borrowed';
  }
  if (state.money < state.loan) return false;
  state.money -= state.loan;
  state.loan = 0;
  return 'repaid';
}

/** Stock capacity of a selling building, shed bonus included. */
export function capacityOf(state, building) {
  let cap = LEVEL_CAPACITY[building.level - 1];
  if (countSupport(state, 'shed') > 0) cap += SHED_CAPACITY_BONUS;
  return cap;
}

/** Total stock across every selling building (the HUD stock readout). */
export function totalStock(state) {
  let n = 0;
  for (const slot of state.slots) if (slot && BUILDINGS[slot.type].kind === 'sell') n += slot.stock;
  return n;
}

/** Build `type` on an empty slot. Returns true when built (and paid for). */
export function build(state, index, type) {
  if (state.slots[index]) return false;
  const spec = BUILDINGS[type];
  if (!spec || state.money < spec.cost) return false;
  state.money -= spec.cost;
  state.today.build += spec.cost;
  state.slots[index] = {
    type,
    level: 1,
    price: spec.price ?? 0,
    stock: spec.kind === 'sell' ? 10 : 0,
    queue: [],
    serving: null,
    serveTimer: 0,
    staffed: false,
    staffRole: null,
    autoRestock: true,
    todayRevenue: 0,
    todayTips: 0,
    todayServed: 0,
    todayLost: 0,
    todayRestock: 0,
    lifeRevenue: 0,
    lifeTips: 0,
    lifeServed: 0,
  };
  return true;
}

/** Upgrade a building one level (faster, more stock room). */
export function upgrade(state, index) {
  const b = state.slots[index];
  if (!b || b.level >= MAX_LEVEL) return false;
  const cost = Math.round(BUILDINGS[b.type].cost * UPGRADE_COST_RATE[b.level]);
  if (state.money < cost) return false;
  state.money -= cost;
  state.today.build += cost;
  b.level += 1;
  return true;
}

/** The cost of the next upgrade, or null at max level. */
export function upgradeCost(building) {
  if (!building || building.level >= MAX_LEVEL) return null;
  return Math.round(BUILDINGS[building.type].cost * UPGRADE_COST_RATE[building.level]);
}

/** Demolish a building for a partial refund; its queue walks away. */
export function demolish(state, index) {
  const b = state.slots[index];
  if (!b) return false;
  state.money += Math.round(BUILDINGS[b.type].cost * DEMOLISH_REFUND);
  for (const guest of b.queue) guest.mode = 'choose';
  if (b.serving) b.serving.mode = 'choose';
  if (b.staffed) {
    const member = state.staff.find((s) => s.slot === index);
    if (member) member.slot = -1;
  }
  b.staffed = false;
  b.staffRole = null;
  state.slots[index] = null;
  return true;
}

/** Buy one batch of stock for a selling building (half price on supplier-sale days, adjusted by tonight's edict and the season contract). */
export function restock(state, index) {
  const b = state.slots[index];
  if (!b || BUILDINGS[b.type].kind !== 'sell') return false;
  const room = capacityOf(state, b) - b.stock;
  if (room <= 0) return false;
  const units = Math.min(RESTOCK_BATCH, room);
  let cost = units * BUILDINGS[b.type].stockCost;
  if (state.event === 'supplier') cost = Math.round(cost / 2);
  cost = Math.round(cost * edictOf(state).restock * contractOf(state).restock);
  if (state.money < cost) return false;
  state.money -= cost;
  state.today.restock += cost;
  b.todayRestock += cost;
  b.stock += units;
  return true;
}

/** Nudge a building's price by `delta`, kept inside a sane band. */
export function adjustPrice(state, index, delta) {
  const b = state.slots[index];
  if (!b || BUILDINGS[b.type].kind !== 'sell') return false;
  b.price = Math.max(1, Math.min(30, b.price + delta));
  return true;
}

/**
 * Hire a staff member in one of the three roles (Cook, Host, Hawker; wages are
 * settled at day end). With no role named the hire rotates Cook, Host, Hawker
 * so a fresh roster covers all three.
 */
export function hire(state, role) {
  if (state.staff.length >= MAX_STAFF) return false;
  const name = STAFF_NAMES[state.staff.length % STAFF_NAMES.length];
  const picked = STAFF_ROLE_IDS.includes(role)
    ? role
    : STAFF_ROLE_IDS[state.staff.length % STAFF_ROLE_IDS.length];
  state.staff.push({ name, role: picked, slot: -1, hiredDay: state.day });
  return true;
}

/** Let a staff member go. */
export function fire(state, staffIndex) {
  const member = state.staff[staffIndex];
  if (!member) return false;
  if (member.slot >= 0 && state.slots[member.slot]) {
    state.slots[member.slot].staffed = false;
    state.slots[member.slot].staffRole = null;
  }
  state.staff.splice(staffIndex, 1);
  return true;
}

/** Assign a staff member to a selling building (or -1 to unassign). */
export function assign(state, staffIndex, slotIndex) {
  const member = state.staff[staffIndex];
  if (!member) return false;
  if (member.slot >= 0 && state.slots[member.slot]) {
    state.slots[member.slot].staffed = false;
    state.slots[member.slot].staffRole = null;
  }
  member.slot = slotIndex;
  if (slotIndex >= 0 && state.slots[slotIndex]) {
    state.slots[slotIndex].staffed = true;
    state.slots[slotIndex].staffRole = member.role ?? 'cook';
  }
  return true;
}

/** The in-game clock as "19:42" for the HUD. */
export function clockLabel(state) {
  const span = DAY_END_HOUR - DAY_START_HOUR;
  const hours = DAY_START_HOUR + (state.clock / DAY_SECONDS) * span;
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  return `${h}:${String(m).padStart(2, '0')}`;
}

/** Close the day: settle the books, send everyone home, ready the profit screen. */
export function closeDay(state) {
  state.dayOpen = false;
  state.customers = [];
  for (const slot of state.slots) {
    if (!slot) continue;
    slot.queue = [];
    slot.serving = null;
  }
  state.floaters = [];
  state.lastLedger = settleDay(state);
  return state.lastLedger;
}

/** Start the next day after the profit screen: yesterday's forecast arrives. */
export function nextDay(state, rng) {
  state.day += 1;
  rollDay(state, rng, true);
}

/**
 * Advance the market by dt seconds: the clock, guest arrivals, the customer sim,
 * and auto-restock for buildings that opted in. Returns event flags.
 */
export function stepWorld(world, dt) {
  const { state, rng } = world;
  if (!state.dayOpen) return 0;
  state.clock += dt;

  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    state.spawnTimer = 1 / Math.max(0.05, BASE_SPAWN_RATE * attractiveness(state));
    if (state.customers.length < 60) state.customers.push(makeCustomer(state, rng));
  }

  if (state.critic.tonight && !state.critic.arrived
    && state.clock >= DAY_SECONDS * CRITIC_AT) {
    state.critic.arrived = true;
    state.customers.push(makeCritic(state, rng));
    state.notices.push('The critic has arrived');
  }

  stepCustomers(state, rng, dt);

  for (let i = 0; i < state.slots.length; i += 1) {
    const b = state.slots[i];
    if (b && b.autoRestock && BUILDINGS[b.type].kind === 'sell' && b.stock <= 2) restock(state, i);
  }

  if (state.clock >= DAY_SECONDS) {
    closeDay(state);
    return EVENT_DAY_END | (state.money < 0 ? EVENT_BANKRUPT : 0);
  }
  return 0;
}
