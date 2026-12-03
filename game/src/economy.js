// The money side of the market: what a guest will pay (a Hawker's stall commands
// more, iced drinks cost dear on a heatwave night, each of the four guest kinds
// carries its own purse, and the Festival finish spends freely), how attractive
// the lane is (lanterns, reputation, event, critic, weather and season
// together), how the night critic scores a stall, what tomorrow's forecast
// crowd looks like, the per-stall P&L audit (best stall, avoidable loss), the
// three staff roles' wages, and the day-end settlement that turns a day of
// trading into the profit screen. Pure functions over the world state — no DOM.
import {
  BUILDINGS, CRITIC_EVERY, CRITIC_FOOTFALL, DAILY_RENT, EVENTS, FORECAST_BUSY_MIN,
  FORECAST_PACKED_MIN, FORECAST_QUIET_MAX, GOAL_DAY, GOAL_NET_WORTH,
  GUEST_KIND_IDS, GUEST_KINDS, HAWKER_WILLINGNESS, HEAT_DRINK_MULTIPLIER,
  MAX_LEVEL, SEASONS, SPOILAGE_RATE, SPOILAGE_WITH_SHED, STAFF_ROLES, STAFF_WAGE,
  TREND_MULTIPLIER, WEATHERS, WIND_LANTERN_FACTOR, daysLeftInSeason,
  seasonDay, seasonForDay,
} from './config.js';

/** Tonight's season spec, from the day counter. */
export function seasonOf(state) {
  return SEASONS[seasonForDay(state.day)];
}

/** Tomorrow's season spec (the forecast plans against it). */
export function tomorrowSeasonOf(state) {
  return SEASONS[seasonForDay(state.day + 1)];
}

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

/** The lantern pull tonight: high wind halves what the gardens contribute. */
export function lanternPull(state, weather = state.weather) {
  const lanterns = countSupport(state, 'lantern');
  return 0.18 * lanterns * (weather === 'wind' ? WIND_LANTERN_FACTOR : 1);
}

/**
 * How strongly the lane pulls guests in: lanterns and reputation raise it, the
 * night's event, weather and season scale it, and the critic's last review
 * scales it until the next critic night. Around 1 is a normal evening.
 */
export function attractiveness(state) {
  const base = 0.75 + lanternPull(state) + 0.35 * state.reputation;
  const weather = WEATHERS[state.weather ?? 'clear'];
  return base * EVENTS[state.event].footfall * weather.footfall
    * seasonOf(state).footfall * criticFootfall(state);
}

/** Footfall multiplier from the critic's most recent review (1 before any review). */
export function criticFootfall(state) {
  const stars = state.critic?.lastStars ?? 0;
  return stars > 0 ? CRITIC_FOOTFALL[stars] : 1;
}

/**
 * Tomorrow's expected crowd, previewed from today's market: lanterns and
 * reputation as they stand, tomorrow's rolled event and weather, and the
 * critic's last review. Building or repricing tonight moves the real crowd;
 * the preview is what today's decisions are planned against.
 */
export function forecastFootfall(state) {
  const weather = state.forecast?.weather ?? 'clear';
  const base = 0.75 + lanternPull(state, weather) + 0.35 * state.reputation;
  const event = state.forecast?.event ?? 'none';
  return base * EVENTS[event].footfall * WEATHERS[weather].footfall
    * tomorrowSeasonOf(state).footfall * criticFootfall(state);
}

/** Tomorrow's crowd in one word: Quiet, Normal, Busy or Packed. */
export function forecastBand(state) {
  const crowd = forecastFootfall(state);
  if (crowd >= FORECAST_PACKED_MIN) return 'Packed';
  if (crowd >= FORECAST_BUSY_MIN) return 'Busy';
  if (crowd < FORECAST_QUIET_MAX) return 'Quiet';
  return 'Normal';
}

/**
 * The full tomorrow forecast for panels and screens: the rolled event, trend
 * dish and weather (exact — that night is the night that arrives), the crowd
 * preview and its band, whether tomorrow is a critic night, and tomorrow's
 * season — including the turn warning on a season's last day, so seating,
 * stock and staff can be readied before the sky changes.
 */
export function tomorrowForecast(state) {
  const event = state.forecast?.event ?? 'none';
  const trend = state.forecast?.trend ?? 'snack';
  const weather = state.forecast?.weather ?? 'clear';
  const season = seasonForDay(state.day);
  const tomorrowSeason = seasonForDay(state.day + 1);
  return {
    event,
    eventName: EVENTS[event].name,
    trend,
    trendName: BUILDINGS[trend].name,
    weather,
    weatherName: WEATHERS[weather].name,
    footfall: forecastFootfall(state),
    band: forecastBand(state),
    criticTomorrow: (state.day + 1) % CRITIC_EVERY === 0,
    season,
    seasonName: SEASONS[season].name,
    seasonDay: seasonDay(state.day),
    daysLeftInSeason: daysLeftInSeason(state.day),
    tomorrowSeason,
    tomorrowSeasonName: SEASONS[tomorrowSeason].name,
    seasonTurnsTomorrow: tomorrowSeason !== season,
  };
}

/**
 * The critic's verdict on one stall, 1-5 stars: a fair price earns, a long wait
 * costs, and level and nearby seating help. Deterministic — the same stall served
 * the same way always earns the same review.
 */
export function criticStars(state, building, waited, index) {
  const fair = willingness(state, building);
  let score = 3;
  if (building.price <= fair * 0.85) score += 1;
  else if (building.price > fair * 1.3) score -= 1.5;
  else if (building.price > fair) score -= 0.5;
  score -= Math.min(1.5, waited * 0.08);
  score += 0.5 * (building.level - 1);
  if (building.staffed) score += 0.5;
  if (seatingBeside(state, index)) score += 0.5;
  return Math.max(1, Math.min(5, Math.round(score)));
}

/** The most a guest will happily pay at this building tonight. */
export function willingness(state, building) {
  const spec = BUILDINGS[building.type];
  let value = spec.price * (0.8 + 0.4 * state.reputation) * EVENTS[state.event].spend
    * seasonOf(state).spend;
  if (state.trend === building.type) value *= TREND_MULTIPLIER;
  if (state.weather === 'heat' && building.type === 'drink') value *= HEAT_DRINK_MULTIPLIER;
  value *= 1 + 0.08 * (building.level - 1);
  if (building.staffRole === 'hawker') value *= HAWKER_WILLINGNESS;
  return value;
}

/**
 * The most this guest will happily pay: the building's fair price scaled by
 * their kind's purse — tourists pay 30% more, students 20% less. The critic
 * is always judged against the base price above, never a kind's purse.
 */
export function willingnessFor(state, building, guest) {
  const kind = GUEST_KINDS[guest?.kind];
  return willingness(state, building) * (kind ? kind.spend : 1);
}

/** A fresh served-by-kind counter for one day's trading. */
export function emptyKindCounts() {
  const counts = {};
  for (const id of GUEST_KIND_IDS) counts[id] = 0;
  return counts;
}

/**
 * Tonight's served crowd in one line — "9 regulars · 4 families · 3 tourists
 * · 2 students" — or the short form for narrow panels. Kinds with no sales
 * are left out; an empty night reads "no guests served yet".
 */
const KIND_PLURALS = { regular: 'regulars', family: 'families', tourist: 'tourists', student: 'students' };

export function crowdMix(kinds, short = false) {
  const parts = [];
  for (const id of GUEST_KIND_IDS) {
    const n = kinds?.[id] ?? 0;
    if (n <= 0) continue;
    if (short) parts.push(`${n} ${id.slice(0, 4)}`);
    else parts.push(`${n} ${n === 1 ? GUEST_KINDS[id].name.toLowerCase() : KIND_PLURALS[id]}`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'no guests served yet';
}

/** One staff member's daily wage, by role (Cooks cost the base wage). */
export function staffWageOf(member) {
  return STAFF_ROLES[member?.role]?.wage ?? STAFF_WAGE;
}

/** The roster by role: counts and the total daily wage bill, for panels. */
export function staffRolesSummary(state) {
  const counts = { cook: 0, host: 0, hawker: 0 };
  let wageBill = 0;
  for (const member of state.staff) {
    if (counts[member.role] !== undefined) counts[member.role] += 1;
    wageBill += staffWageOf(member);
  }
  return { counts, wageBill, total: state.staff.length };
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
  // Audit first: the P&L rows price tonight's spoilage from the stock on hand.
  const audit = stallPnL(state, spoilRate);
  const avoidable = avoidableLoss(state, spoilRate);
  const best = audit.length > 0 && audit[0].served > 0 ? audit[0] : null;
  let spoiled = 0;
  for (const slot of state.slots) {
    if (!slot || BUILDINGS[slot.type].kind !== 'sell') continue;
    const lost = Math.floor(slot.stock * spoilRate);
    slot.stock -= lost;
    spoiled += lost;
  }
  const wages = staffRolesSummary(state).wageBill;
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
    critic: state.critic?.tonight && state.critic.stars > 0
      ? { stars: state.critic.stars, stall: state.critic.stallName }
      : null,
    weather: state.weather ?? 'clear',
    season: seasonForDay(state.day),
    seasonName: seasonOf(state).name,
    forecast: state.forecast
      ? { event: state.forecast.event, trend: state.forecast.trend, weather: state.forecast.weather ?? 'clear' }
      : null,
    pnl: audit,
    best: best ? { name: best.name, revenue: best.revenue, served: best.served, margin: best.margin } : null,
    avoidable,
    kinds: { ...emptyKindCounts(), ...(state.today.kinds ?? {}) },
  };
  ledger.net = ledger.revenue - ledger.restock - ledger.build - ledger.wages - ledger.rent;
  state.money -= wages + DAILY_RENT;
  state.totals.revenue += ledger.revenue;
  state.totals.served += ledger.served;
  state.totals.lost += ledger.lost;
  state.ledger.push(ledger);
  state.today = { revenue: 0, restock: 0, build: 0, served: 0, lost: 0, kinds: emptyKindCounts() };
  for (const slot of state.slots) {
    if (!slot || BUILDINGS[slot.type].kind !== 'sell') continue;
    slot.todayRevenue = 0;
    slot.todayServed = 0;
    slot.todayLost = 0;
    slot.todayRestock = 0;
  }
  return ledger;
}

/**
 * The per-stall P&L audit for today: one row per selling building with its
 * revenue, guests served and lost, restock spend, and cash margin (revenue
 * minus restock minus the value of stock spoiled tonight at `spoilRate`).
 * Sorted best margin first — the audit the profit screen and panels read.
 */
export function stallPnL(state, spoilRate = SPOILAGE_RATE) {
  const rows = [];
  for (let i = 0; i < state.slots.length; i += 1) {
    const b = state.slots[i];
    if (!b || BUILDINGS[b.type].kind !== 'sell') continue;
    const spoiledUnits = Math.floor(b.stock * spoilRate);
    const spoilValue = spoiledUnits * BUILDINGS[b.type].stockCost;
    rows.push({
      index: i,
      name: BUILDINGS[b.type].name,
      revenue: Math.round(b.todayRevenue),
      served: b.todayServed,
      lost: b.todayLost,
      restock: Math.round(b.todayRestock),
      spoiledUnits,
      spoilValue,
      lostValue: b.todayLost * b.price,
      margin: Math.round(b.todayRevenue - b.todayRestock - spoilValue),
    });
  }
  rows.sort((a, c) => c.margin - a.margin || c.revenue - a.revenue);
  return rows;
}

/** Today's best stall by cash margin, or null before any stall has traded. */
export function bestStall(state, spoilRate = SPOILAGE_RATE) {
  const rows = stallPnL(state, spoilRate);
  return rows.length > 0 && rows[0].served > 0 ? rows[0] : null;
}

/**
 * The avoidable loss: money left on the lane today that better play recovers —
 * stock that spoiled overnight (a shed, tighter restocking) plus sales lost to
 * guests who walked away (staffing, seating, fairer prices). Exact from the
 * audit rows, never estimated from totals.
 */
export function avoidableLoss(state, spoilRate = SPOILAGE_RATE) {
  let spoilValue = 0;
  let lostValue = 0;
  let spoiledUnits = 0;
  let lostGuests = 0;
  for (const row of stallPnL(state, spoilRate)) {
    spoilValue += row.spoilValue;
    lostValue += row.lostValue;
    spoiledUnits += row.spoiledUnits;
    lostGuests += row.lost;
  }
  return { total: spoilValue + lostValue, spoilValue, lostValue, spoiledUnits, lostGuests };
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
