// The money side of the market: what a guest will pay, how attractive the lane is,
// and the day-end settlement that turns a day of trading into the profit screen.
// Pure functions over the world state — no DOM, no drawing.
import {
  BUILDINGS, DAILY_RENT, EVENTS, GOAL_DAY, GOAL_NET_WORTH, MAX_LEVEL,
  SPOILAGE_RATE, SPOILAGE_WITH_SHED, STAFF_WAGE, TREND_MULTIPLIER,
} from './config.js';

/** Count the support buildings of one type on the plot. */
export function countSupport(state, type) {
  let n = 0;
  for (const slot of state.slots) if (slot && slot.type === type) n += 1;
  return n;
}

/** True when a Seating Terrace stands in a slot orthogonally beside `index`. */
export function seatingBeside(state, index) {
  const cols = 5;
  const x = index % cols;
  const y = Math.floor(index / cols);
  const neighbours = [];
  if (x > 0) neighbours.push(index - 1);
  if (x < cols - 1) neighbours.push(index + 1);
  if (y > 0) neighbours.push(index - cols);
  if (y < 2) neighbours.push(index + cols);
  return neighbours.some((i) => state.slots[i] && state.slots[i].type === 'seating');
}

/**
 * How strongly the lane pulls guests in: lanterns and reputation raise it, the
 * night's event scales it. Around 1 is a normal evening.
 */
export function attractiveness(state) {
  const lanterns = countSupport(state, 'lantern');
  const base = 0.75 + 0.18 * lanterns + 0.35 * state.reputation;
  return base * EVENTS[state.event].footfall;
}

/** The most a guest will happily pay at this building tonight. */
export function willingness(state, building) {
  const spec = BUILDINGS[building.type];
  let value = spec.price * (0.8 + 0.4 * state.reputation) * EVENTS[state.event].spend;
  if (state.trend === building.type) value *= TREND_MULTIPLIER;
  value *= 1 + 0.08 * (building.level - 1);
  return value;
}

/** Cash plus the resale value of every building: the number the goal is measured on. */
export function netWorth(state) {
  let worth = state.money;
  for (const slot of state.slots) {
    if (slot) worth += BUILDINGS[slot.type].cost * (0.6 + 0.3 * (slot.level - 1));
  }
  return Math.round(worth);
}

/**
 * Settle the finished day: spoilage first, then wages and rent out of the till.
 * Returns the ledger the profit screen shows and folds it into the running totals.
 */
export function settleDay(state) {
  const shed = countSupport(state, 'shed') > 0;
  const spoilRate = shed ? SPOILAGE_WITH_SHED : SPOILAGE_RATE;
  let spoiled = 0;
  for (const slot of state.slots) {
    if (!slot || BUILDINGS[slot.type].kind !== 'sell') continue;
    const lost = Math.floor(slot.stock * spoilRate);
    slot.stock -= lost;
    spoiled += lost;
  }
  const wages = state.staff.length * STAFF_WAGE;
  const ledger = {
    day: state.day,
    revenue: Math.round(state.today.revenue),
    restock: Math.round(state.today.restock),
    build: Math.round(state.today.build),
    wages,
    rent: DAILY_RENT,
    spoiled,
    served: state.today.served,
    lost: state.today.lost,
  };
  ledger.net = ledger.revenue - ledger.restock - ledger.build - ledger.wages - ledger.rent;
  state.money -= wages + DAILY_RENT;
  state.totals.revenue += ledger.revenue;
  state.totals.served += ledger.served;
  state.totals.lost += ledger.lost;
  state.ledger.push(ledger);
  state.today = { revenue: 0, restock: 0, build: 0, served: 0, lost: 0 };
  return ledger;
}

/** 'won', 'bankrupt' or null, judged at a day end. */
export function outcome(state) {
  if (state.money < 0) return 'bankrupt';
  if (netWorth(state) >= GOAL_NET_WORTH) return 'won';
  if (state.day > GOAL_DAY && netWorth(state) < GOAL_NET_WORTH) return 'missed';
  return null;
}

/** A short label for a building's level, for panels and the outline. */
export function levelLabel(building) {
  return building.level >= MAX_LEVEL ? 'Lv MAX' : `Lv ${building.level}`;
}
