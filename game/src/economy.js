// The money side of the market: what a guest will pay (a Hawker's stall commands
// more, iced drinks cost dear on a heatwave night, each of the four guest kinds
// carries its own purse, the Festival finish spends freely, a fresh-supply
// contract's stock commands a little more, and a stall in a neighbour synergy
// pair commands 10% more per pair), what a happy guest tips
// on top of the bill, which synergy pairs stand on the plot tonight, how
// attractive the lane is (lanterns, reputation, event, critic, weather and
// season together), how the night critic scores a stall, when a guest defects
// to the rival cart's undercut and what that defection costs, what tomorrow's
// forecast crowd looks like, the per-stall P&L audit (best stall, avoidable
// loss), the three staff roles' wages, the day-end star rating, the eight
// campaign medals earned across the run, tonight's edict and the season's
// supplier contract, and the day-end settlement that
// turns a day of trading into the profit screen. Pure functions over the
// world state — no DOM.
import {
  BUILDINGS, CONTRACTS, CRITIC_EVERY, CRITIC_FOOTFALL, DAILY_RENT, EDICTS,
  EDICT_OFFERS_PER_DAY, EVENTS, FORECAST_BUSY_MIN,
  FORECAST_PACKED_MIN, FORECAST_QUIET_MAX, GOAL_DAY, GOAL_NET_WORTH,
  GUEST_KIND_IDS, GUEST_KINDS, HAWKER_PULL, HAWKER_WILLINGNESS,
  HEAT_DRINK_MULTIPLIER, LOAN_INTEREST,
  MAX_LEVEL, MEDALS, MEDAL_CLEAN_SERVED, MEDAL_CROWD_SERVED, MEDAL_FULL_LANE,
  MEDAL_HALFWAY_WORTH, MEDAL_SYNERGY_PAIRS, MEDAL_TIPS_NIGHT, PLOT,
  RIVAL_DEFECT_CAP, RIVAL_DEFECT_MAX, RIVAL_DEFECT_SLOPE,
  RIVAL_STUDENT_BONUS, SEASONS, SPOILAGE_RATE, SPOILAGE_WITH_SHED, STAFF_ROLES,
  STAFF_WAGE, SYNERGIES, SYNERGY_WILLINGNESS, TIP_HAPPY, TIP_JOYFUL,
  TIP_JOYFUL_RATE, TIP_RATE, TREND_MULTIPLIER, WEATHERS,
  WIND_LANTERN_FACTOR, daysLeftInSeason, seasonDay, seasonForDay,
} from './config.js';

/** Tonight's season spec, from the day counter. */
export function seasonOf(state) {
  return SEASONS[seasonForDay(state.day)];
}

/** Tomorrow's season spec (the forecast plans against it). */
export function tomorrowSeasonOf(state) {
  return SEASONS[seasonForDay(state.day + 1)];
}

/** The neutral edict: no policy tonight, every multiplier 1. */
export const NO_EDICT = {
  id: null, name: 'No edict', short: 'None', blurb: 'the lane runs as usual',
  footfall: 1, spend: 1, service: 1, wages: 1, restock: 1, spoil: 1,
  rentAdd: 0, patience: 0, rainSeatFactor: 1,
  hawkerWillingness: HAWKER_WILLINGNESS, hawkerPull: HAWKER_PULL,
};

/** Tonight's edict spec (NO_EDICT when the player picked none). */
export function edictOf(state) {
  return EDICTS.find((e) => e.id === state.edict) ?? NO_EDICT;
}

/**
 * The edicts on offer for `day`: three of the six, rotating by day number so
 * the choice argues with the forecast differently every morning. Pure
 * arithmetic on the day — no rng draw, so the forecast stays exact.
 */
export function edictOffersForDay(day) {
  const start = ((day - 1) % EDICTS.length + EDICTS.length) % EDICTS.length;
  const offers = [];
  for (let i = 0; i < EDICT_OFFERS_PER_DAY; i += 1) {
    offers.push(EDICTS[(start + i) % EDICTS.length]);
  }
  return offers;
}

/** Tonight's edict plus today's offers, for the panels' one-line reads. */
export function edictSummary(state) {
  const tonight = edictOf(state);
  const offers = edictOffersForDay(state.day);
  return {
    tonight,
    offers,
    offersLine: offers.map((e) => e.short).join(' · '),
  };
}

/** The neutral contract: no supply deal this season, every multiplier 1. */
export const NO_CONTRACT = {
  id: null, name: 'No contract', short: 'None', blurb: 'spot prices, as usual',
  restock: 1, spoil: 1, spend: 1, wages: 1, rentAdd: 0,
};

/**
 * This season's supplier contract spec (NO_CONTRACT when the player picked
 * none, or when the season has turned since the pick — a contract commits one
 * season and lapses at the turn, so each season is argued afresh).
 */
export function contractOf(state) {
  if (!state.contract || state.contractSeason !== seasonForDay(state.day)) return NO_CONTRACT;
  return CONTRACTS.find((c) => c.id === state.contract) ?? NO_CONTRACT;
}

/** True when the picked contract still covers `day` (same season as the pick). */
export function contractActiveOn(state, day) {
  return Boolean(state.contract) && state.contractSeason === seasonForDay(day)
    && CONTRACTS.some((c) => c.id === state.contract);
}

/** The active contract plus its remaining run, for the panels' one-line reads. */
export function contractSummary(state) {
  const active = contractOf(state);
  const daysLeft = active.id ? daysLeftInSeason(state.day) : 0;
  return {
    active,
    daysLeft,
    line: active.id ? `${active.name} (${daysLeft}d left)` : 'none (C to pick)',
  };
}

/** The bank loan's one-line read for the panels: amount out and nightly interest. */
export function loanSummary(state) {
  const out = state.loan ?? 0;
  return {
    out,
    interest: out ? LOAN_INTEREST : 0,
    line: out ? `$${out} out · $${LOAN_INTEREST}/night (L to repay)` : 'none (L to borrow $400)',
  };
}

/** Count the support buildings of one type on the plot. */
export function countSupport(state, type) {
  let n = 0;
  for (const slot of state.slots) if (slot && slot.type === type) n += 1;
  return n;
}

/** The slot indices orthogonally beside `index` (sharing an edge on the plot). */
export function adjacentIndices(index) {
  const cols = PLOT.cols;
  const x = index % cols;
  const y = Math.floor(index / cols);
  const neighbours = [];
  if (x > 0) neighbours.push(index - 1);
  if (x < cols - 1) neighbours.push(index + 1);
  if (y > 0) neighbours.push(index - cols);
  if (y < PLOT.rows - 1) neighbours.push(index + cols);
  return neighbours;
}

/** True when a Seating Terrace stands in a slot orthogonally beside `index`. */
export function seatingBeside(state, index) {
  return adjacentIndices(index).some((i) => state.slots[i] && state.slots[i].type === 'seating');
}

/** The synergy pair two building types form side by side, or null. */
export function synergyNameFor(typeA, typeB) {
  for (const pair of SYNERGIES) {
    const [a, b] = pair.types;
    if ((typeA === a && typeB === b) || (typeA === b && typeB === a)) return pair.name;
  }
  return null;
}

/**
 * The active synergy pairs touching the stall at `index`: one entry per
 * neighbouring selling stall whose type pairs with this one, naming the pair
 * and the partner slot. Empty for support buildings and lonely stalls.
 */
export function synergyPairsAt(state, index) {
  const building = state.slots[index];
  if (!building || BUILDINGS[building.type].kind !== 'sell') return [];
  const pairs = [];
  for (const partner of adjacentIndices(index)) {
    const other = state.slots[partner];
    if (!other || BUILDINGS[other.type].kind !== 'sell') continue;
    const name = synergyNameFor(building.type, other.type);
    if (name) pairs.push({ name, partner, partnerType: other.type });
  }
  return pairs;
}

/**
 * Every active synergy pair on the plot tonight, each counted once
 * (`a` left of or above `b`): the list the plot draws as gold links and the
 * profit screen counts.
 */
export function activeSynergies(state) {
  const active = [];
  for (let i = 0; i < state.slots.length; i += 1) {
    const building = state.slots[i];
    if (!building || BUILDINGS[building.type].kind !== 'sell') continue;
    for (const partner of adjacentIndices(i)) {
      if (partner <= i) continue;
      const other = state.slots[partner];
      if (!other || BUILDINGS[other.type].kind !== 'sell') continue;
      const name = synergyNameFor(building.type, other.type);
      if (name) active.push({ a: i, b: partner, name });
    }
  }
  return active;
}

/** Willingness multiplier from the pairs touching `index`: 1.1 per pair, stacked. */
export function synergyMultiplier(state, index) {
  return SYNERGY_WILLINGNESS ** synergyPairsAt(state, index).length;
}

/** The lantern pull tonight: high wind halves what the gardens contribute. */
export function lanternPull(state, weather = state.weather) {
  const lanterns = countSupport(state, 'lantern');
  return 0.18 * lanterns * (weather === 'wind' ? WIND_LANTERN_FACTOR : 1);
}

/**
 * How strongly the lane pulls guests in: lanterns and reputation raise it, the
 * night's event, weather, season and tonight's edict scale it, and the
 * critic's last review scales it until the next critic night. Around 1 is a
 * normal evening.
 */
export function attractiveness(state) {
  const base = 0.75 + lanternPull(state) + 0.35 * state.reputation;
  const weather = WEATHERS[state.weather ?? 'clear'];
  return base * EVENTS[state.event].footfall * weather.footfall
    * seasonOf(state).footfall * criticFootfall(state) * edictOf(state).footfall;
}

/** Footfall multiplier from the critic's most recent review (1 before any review). */
export function criticFootfall(state) {
  const stars = state.critic?.lastStars ?? 0;
  return stars > 0 ? CRITIC_FOOTFALL[stars] : 1;
}

/** Your cheapest selling stall of `type` tonight ({index, price}), or null. */
export function cheapestStallOfType(state, type) {
  let best = null;
  for (let i = 0; i < state.slots.length; i += 1) {
    const b = state.slots[i];
    if (!b || b.type !== type) continue;
    if (!best || b.price < best.price) best = { index: i, price: b.price };
  }
  return best;
}

/**
 * The chance this guest defects to the rival cart instead of queueing: only
 * when the rival trades tonight, the guest is hungry for the rival's dish,
 * and the rival undercuts your cheapest stall of that type. The wider the
 * relative undercut, the likelier the defection; students defect most
 * readily. The critic never defects, and matching the rival's price wins
 * every guest back. Deterministic in the prices alone — the caller rolls.
 */
export function rivalDefectChance(state, guest) {
  const rival = state.rival;
  if (!rival || !guest || guest.critic) return 0;
  if (guest.taste !== rival.type) return 0;
  const yours = cheapestStallOfType(state, rival.type);
  if (!yours || rival.price >= yours.price) return 0;
  const gap = (yours.price - rival.price) / Math.max(1, yours.price);
  let chance = Math.min(RIVAL_DEFECT_MAX, gap * RIVAL_DEFECT_SLOPE);
  if (guest.kind === 'student') chance += RIVAL_STUDENT_BONUS;
  return Math.min(RIVAL_DEFECT_CAP, chance);
}

/**
 * What one defection costs you: the bill the guest would have paid at your
 * cheapest stall of the rival's type (the rival's own price when you sell
 * none of it). Priced into the avoidable-loss audit — a fairer price recovers it.
 */
export function rivalLossValue(state) {
  const rival = state.rival;
  if (!rival) return 0;
  const yours = cheapestStallOfType(state, rival.type);
  return yours ? yours.price : rival.price;
}

/**
 * One rolled night's expected crowd, previewed from today's market: lanterns
 * and reputation as they stand, that night's rolled event and weather, its
 * season, and the critic's last review. Building or repricing tonight moves
 * the real crowd; the preview is what today's decisions are planned against.
 */
export function nightFootfall(state, night, day) {
  const weather = night?.weather ?? 'clear';
  const base = 0.75 + lanternPull(state, weather) + 0.35 * state.reputation;
  const event = night?.event ?? 'none';
  return base * EVENTS[event].footfall * WEATHERS[weather].footfall
    * SEASONS[seasonForDay(day)].footfall * criticFootfall(state);
}

/** Tomorrow's expected crowd (the first night of the outlook). */
export function forecastFootfall(state) {
  return nightFootfall(state, state.forecast, state.day + 1);
}

/** A previewed crowd in one word: Quiet, Normal, Busy or Packed. */
export function bandFor(crowd) {
  if (crowd >= FORECAST_PACKED_MIN) return 'Packed';
  if (crowd >= FORECAST_BUSY_MIN) return 'Busy';
  if (crowd < FORECAST_QUIET_MAX) return 'Quiet';
  return 'Normal';
}

/** Tomorrow's crowd in one word: Quiet, Normal, Busy or Packed. */
export function forecastBand(state) {
  return bandFor(forecastFootfall(state));
}

/**
 * The forecast outlook: tomorrow plus the nights rolled after it, each with
 * its exact event, trend dish, weather and rival offer, its crowd band
 * previewed from today's market, and its season — so a festival three
 * nights out or a Monsoon turn next week can be stocked, staffed, priced
 * and edicted for today. Stops at the campaign's last day.
 */
export function outlookForecast(state) {
  const nights = [state.forecast, ...(state.outlook ?? [])];
  const out = [];
  for (let i = 0; i < nights.length; i += 1) {
    const day = state.day + 1 + i;
    if (day > GOAL_DAY) break;
    const night = nights[i] ?? {};
    const event = night.event ?? 'none';
    const trend = night.trend ?? 'snack';
    const weather = night.weather ?? 'clear';
    const rival = night.rival ?? null;
    out.push({
      day,
      event,
      eventName: EVENTS[event].name,
      trend,
      trendName: BUILDINGS[trend].name,
      weather,
      weatherName: WEATHERS[weather].name,
      rival,
      rivalTypeName: rival ? BUILDINGS[rival.type].name : null,
      rivalPrice: rival ? rival.price : null,
      footfall: nightFootfall(state, night, day),
      band: bandFor(nightFootfall(state, night, day)),
      criticNight: day % CRITIC_EVERY === 0,
      seasonName: SEASONS[seasonForDay(day)].name,
      seasonTurn: seasonForDay(day) !== seasonForDay(day - 1),
    });
  }
  return out;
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
  const rival = state.forecast?.rival ?? null;
  const season = seasonForDay(state.day);
  const tomorrowSeason = seasonForDay(state.day + 1);
  return {
    event,
    eventName: EVENTS[event].name,
    trend,
    trendName: BUILDINGS[trend].name,
    weather,
    weatherName: WEATHERS[weather].name,
    rival,
    rivalTypeName: rival ? BUILDINGS[rival.type].name : null,
    rivalPrice: rival ? rival.price : null,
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
    edictOffersTomorrow: edictOffersForDay(state.day + 1).map((e) => e.short),
  };
}

/**
 * The critic's verdict on one stall, 1-5 stars: a fair price earns, a long wait
 * costs, and level and nearby seating help. Deterministic — the same stall served
 * the same way always earns the same review.
 */
export function criticStars(state, building, waited, index) {
  const fair = willingness(state, building, index);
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

/**
 * The tip a served guest leaves on a bill of `paid` at `happiness` (0..1):
 * nothing below the happy line, 15% of the bill for a happy guest, 25% for a
 * joyful one, never less than $1 when a tip is left. Deterministic — the same
 * service always earns the same tip, so a fair price and a short queue pay in
 * cash the same night. The caller keeps the critic from tipping.
 */
export function tipFor(paid, happiness) {
  if (happiness >= TIP_JOYFUL) return Math.max(1, Math.round(paid * TIP_JOYFUL_RATE));
  if (happiness >= TIP_HAPPY) return Math.max(1, Math.round(paid * TIP_RATE));
  return 0;
}

/**
 * The day-end star rating, 1-5: the whole night judged at once from its net
 * profit, guests served vs lost, and avoidable loss. Three stars is a solid
 * night that paid its way; four takes a strong profit or a clean lane; five
 * takes both an exceptional profit and a night with nobody lost and nothing
 * wasted. A loss and a lane full of walk-aways cost. A night with no guests
 * served rates 1 — no service, no rating. Deterministic from the ledger
 * numbers alone.
 */
export function dayStars({ net = 0, served = 0, lost = 0, avoidableTotal = 0 } = {}) {
  if (served <= 0) return 1;
  let score = 3;
  if (net >= 800) score += 1.5;
  else if (net >= 400) score += 1;
  else if (net >= 150) score += 0.5;
  else if (net >= 0) score += 0;
  else if (net >= -100) score -= 0.5;
  else score -= 1.5;
  if (lost === 0) score += 0.5;
  else if (lost > served * 0.5) score -= 0.5;
  if (avoidableTotal === 0) score += 0.5;
  else if (avoidableTotal >= 100) score -= 0.5;
  return Math.max(1, Math.min(5, Math.round(score)));
}

/**
 * The most a guest will happily pay at this building tonight. When the stall's
 * slot `index` is named, its neighbour synergy pairs lift the fair price 10%
 * each — a paired stall may fairly charge more.
 */
export function willingness(state, building, index = -1) {
  const spec = BUILDINGS[building.type];
  const edict = edictOf(state);
  const contract = contractOf(state);
  let value = spec.price * (0.8 + 0.4 * state.reputation) * EVENTS[state.event].spend
    * seasonOf(state).spend * edict.spend * contract.spend;
  if (state.trend === building.type) value *= TREND_MULTIPLIER;
  if (state.weather === 'heat' && building.type === 'drink') value *= HEAT_DRINK_MULTIPLIER;
  value *= 1 + 0.08 * (building.level - 1);
  if (building.staffRole === 'hawker') value *= edict.hawkerWillingness;
  if (index >= 0) value *= synergyMultiplier(state, index);
  return value;
}

/**
 * The most this guest will happily pay: the building's fair price scaled by
 * their kind's purse — tourists pay 30% more, students 20% less. The critic
 * is always judged against the base price above, never a kind's purse.
 */
export function willingnessFor(state, building, guest, index = -1) {
  const kind = GUEST_KINDS[guest?.kind];
  return willingness(state, building, index) * (kind ? kind.spend : 1);
}

/**
 * Tonight's price guide for one selling stall: the fair price guests will
 * happily pay (willingness at this slot, so trend, weather, season, edict,
 * contract, level, Hawker and synergy pairs all count) against the price on
 * the sign. The building panel prints it so repricing answers tonight's
 * crowd instead of guessing — over the fair price guests balk and defect,
 * under it money is left on the counter. Pure arithmetic: no rng draw, no
 * state written.
 */
export function priceGuide(state, building, index = -1) {
  const fair = willingness(state, building, index);
  const delta = building.price - fair;
  const verdict = delta > 0.5 ? 'over' : delta < -1 ? 'under' : 'fair';
  return { fair, delta, verdict };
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

/** Cash plus the resale value of every building, minus any bank loan still out. */
export function netWorth(state) {
  let worth = state.money - (state.loan ?? 0);
  for (const slot of state.slots) {
    if (slot) worth += BUILDINGS[slot.type].cost * (0.6 + 0.3 * (slot.level - 1));
  }
  return Math.round(worth);
}

/** Medal ids true right now: tonight's plot and every settled ledger. */
function medalsTrueNow(state) {
  const trueNow = new Set();
  const standing = state.slots.filter((s) => s).length;
  if (standing >= MEDAL_FULL_LANE) trueNow.add('full-lane');
  if (activeSynergies(state).length >= MEDAL_SYNERGY_PAIRS) trueNow.add('synergy-web');
  if (netWorth(state) >= MEDAL_HALFWAY_WORTH) trueNow.add('halfway-rich');
  for (const l of state.ledger) {
    if (l.served >= MEDAL_CROWD_SERVED) trueNow.add('crowd-pleaser');
    if (l.stars === 5) trueNow.add('five-star-night');
    if (l.critic?.stars === 5) trueNow.add('critics-favourite');
    if ((l.avoidable?.total ?? 1) === 0 && l.served >= MEDAL_CLEAN_SERVED) trueNow.add('clean-sweep');
    if ((l.tips ?? 0) >= MEDAL_TIPS_NIGHT) trueNow.add('tip-jar');
  }
  return trueNow;
}

/**
 * The campaign medals earned so far: every medal ever true stays earned, so
 * the set unions the medals stored on settled ledgers with the ones true
 * right now. Returns the earned medal specs in medal order with the count.
 */
export function medalsEarned(state) {
  const ids = medalsTrueNow(state);
  for (const l of state.ledger) {
    for (const id of l.medals?.earned ?? []) ids.add(id);
  }
  const earned = MEDALS.filter((m) => ids.has(m.id));
  return { earned, count: earned.length, total: MEDALS.length };
}

/** Medal count plus the next unearned medal, for the panels' one-line read. */
export function medalSummary(state) {
  const { earned, count, total } = medalsEarned(state);
  const earnedIds = new Set(earned.map((m) => m.id));
  const next = MEDALS.find((m) => !earnedIds.has(m.id)) ?? null;
  return { earned, count, total, next };
}

/**
 * Settle the finished day: spoilage first, then wages and rent out of the till.
 * Returns the ledger the profit screen shows and folds it into the running totals.
 */
export function settleDay(state) {
  const edict = edictOf(state);
  const contract = contractOf(state);
  const shed = countSupport(state, 'shed') > 0;
  const spoilRate = Math.min(0.9, (shed ? SPOILAGE_WITH_SHED : SPOILAGE_RATE) * edict.spoil * contract.spoil);
  // Audit first: the P&L rows price tonight's spoilage from the stock on hand.
  const audit = stallPnL(state, spoilRate);
  const avoidable = avoidableLoss(state, spoilRate);
  const best = audit.length > 0 && audit[0].served > 0 ? audit[0] : null;
  const worst = best && audit.length > 1 ? audit[audit.length - 1] : null;
  let spoiled = 0;
  for (const slot of state.slots) {
    if (!slot || BUILDINGS[slot.type].kind !== 'sell') continue;
    const lost = Math.floor(slot.stock * spoilRate);
    slot.stock -= lost;
    spoiled += lost;
  }
  const wages = Math.round(staffRolesSummary(state).wageBill * edict.wages * contract.wages);
  const rent = DAILY_RENT + edict.rentAdd + contract.rentAdd;
  const loanInterest = state.loan ? LOAN_INTEREST : 0;
  const ledger = {
    day: state.day,
    revenue: Math.round(state.today.revenue),
    tips: Math.round(state.today.tips ?? 0),
    restock: Math.round(state.today.restock),
    build: Math.round(state.today.build),
    wages,
    rent,
    loanInterest,
    loan: state.loan ?? 0,
    edict: edict.id ? { id: edict.id, name: edict.name, blurb: edict.blurb } : null,
    contract: contract.id ? { id: contract.id, name: contract.name, blurb: contract.blurb } : null,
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
      ? { event: state.forecast.event, trend: state.forecast.trend, weather: state.forecast.weather ?? 'clear', rival: state.forecast.rival ?? null }
      : null,
    outlook: outlookForecast(state).map((o) => ({
      day: o.day, band: o.band, weather: o.weather, event: o.event, trend: o.trend, rival: o.rival,
    })),
    rival: state.rival
      ? {
        type: state.rival.type, typeName: BUILDINGS[state.rival.type].name,
        price: state.rival.price,
        lostGuests: state.today.rivalLost ?? 0,
        lostValue: Math.round(state.today.rivalLostValue ?? 0),
      }
      : null,
    pnl: audit,
    best: best ? { name: best.name, revenue: best.revenue + best.tips, served: best.served, margin: best.margin } : null,
    worst: worst ? { name: worst.name, revenue: worst.revenue + worst.tips, served: worst.served, margin: worst.margin } : null,
    avoidable,
    kinds: { ...emptyKindCounts(), ...(state.today.kinds ?? {}) },
    synergies: (() => {
      const active = activeSynergies(state);
      return { count: active.length, names: [...new Set(active.map((p) => p.name))] };
    })(),
  };
  ledger.net = ledger.revenue + ledger.tips - ledger.restock - ledger.build - ledger.wages - ledger.rent - ledger.loanInterest;
  ledger.stars = dayStars({
    net: ledger.net, served: ledger.served,
    lost: ledger.lost + (ledger.rival?.lostGuests ?? 0),
    avoidableTotal: avoidable.total,
  });
  state.money -= wages + rent + loanInterest;
  state.totals.revenue += ledger.revenue;
  state.totals.tips = (state.totals.tips ?? 0) + ledger.tips;
  state.totals.served += ledger.served;
  state.totals.lost += ledger.lost;
  state.totals.rivalLost = (state.totals.rivalLost ?? 0) + (ledger.rival?.lostGuests ?? 0);
  state.ledger.push(ledger);
  // Medals settle with the day: tonight's ledger can earn them, and the fresh
  // ones (true now, absent from yesterday's set) are named on the profit screen.
  const medalsNow = medalsEarned(state);
  const prevEarned = state.ledger.length >= 2
    ? state.ledger[state.ledger.length - 2].medals?.earned ?? []
    : [];
  ledger.medals = {
    count: medalsNow.count,
    earned: medalsNow.earned.map((m) => m.id),
    fresh: medalsNow.earned.filter((m) => !prevEarned.includes(m.id)).map((m) => m.name),
  };
  state.today = { revenue: 0, tips: 0, restock: 0, build: 0, served: 0, lost: 0, kinds: emptyKindCounts(), rivalLost: 0, rivalLostValue: 0 };
  for (const slot of state.slots) {
    if (!slot || BUILDINGS[slot.type].kind !== 'sell') continue;
    slot.todayRevenue = 0;
    slot.todayTips = 0;
    slot.todayServed = 0;
    slot.todayLost = 0;
    slot.todayRestock = 0;
  }
  return ledger;
}

/**
 * The per-stall P&L audit for today: one row per selling building with its
 * revenue (bills paid), guest tips on top, guests served and lost, restock
 * spend, and cash margin (revenue plus tips minus restock minus the value of
 * stock spoiled tonight at `spoilRate`). Sorted best margin first — the audit
 * the profit screen and panels read.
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
      tips: Math.round(b.todayTips ?? 0),
      served: b.todayServed,
      lost: b.todayLost,
      restock: Math.round(b.todayRestock),
      spoiledUnits,
      spoilValue,
      lostValue: b.todayLost * b.price,
      margin: Math.round(b.todayRevenue + (b.todayTips ?? 0) - b.todayRestock - spoilValue),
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
 * Today's worst stall by cash margin — the turnaround candidate the profit
 * screen names beside the best stall, so tonight's loser gets tomorrow's
 * reprice, restaff or new neighbour. Null until at least two stalls trade.
 */
export function worstStall(state, spoilRate = SPOILAGE_RATE) {
  const rows = stallPnL(state, spoilRate);
  return rows.length > 1 && rows[0].served > 0 ? rows[rows.length - 1] : null;
}

/**
 * The avoidable loss: money left on the lane today that better play recovers —
 * stock that spoiled overnight (a shed, tighter restocking), sales lost to
 * guests who walked away (staffing, seating, fairer prices), and guests who
 * defected to the rival cart's undercut (match the price to win them back).
 * Exact from the audit rows and the rival counters, never estimated.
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
  const rivalValue = Math.round(state.today.rivalLostValue ?? 0);
  const rivalGuests = state.today.rivalLost ?? 0;
  return {
    total: spoilValue + lostValue + rivalValue,
    spoilValue, lostValue, spoiledUnits, lostGuests, rivalValue, rivalGuests,
  };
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
