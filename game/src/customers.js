// The guests of Senja Market: they arrive at the gate in four kinds (regulars,
// families, tourists, students — each with its own patience, purse and appetite),
// pick a stall by taste, price, queue length and neighbour synergy pairs (a
// paired stall pulls guests in and may fairly charge more), wait their turn, pay
// (a coin pops over the counter — a happy guest adds a tip on top, shown on the
// same floater), and leave happy or not. Their happiness feeds the market's
// reputation, which feeds tomorrow's crowd — the loop the whole game turns on.
// On critic nights one guest is the reviewer: served like anyone else (but
// never tipping), then their stars land on the market. A guest hungry for the
// rival cart's dish may defect to its undercut instead of queueing — priced
// into the avoidable-loss audit, so a fairer price wins them back.
import {
  BASE_PATIENCE, BUILDINGS, GUEST_KIND_IDS, GUEST_KINDS,
  HOST_HAPPINESS_BONUS, HOST_PATIENCE_BONUS, LEVEL_SPEED, RAIN_PATIENCE_FACTOR,
  RAIN_SEATING_BONUS, SEATING_PATIENCE_BONUS, STAFF_HELP_SPEED, STAFF_SPEED,
  SYNERGY_PULL, TREND_TYPES,
} from './config.js';
import {
  criticStars, edictOf, rivalDefectChance, rivalLossValue, seatingBeside,
  synergyPairsAt, tipFor, willingnessFor,
} from './economy.js';
import { GATE, QUEUE_MAX, RIVAL_SPOT, counterSpot, queueSpot } from './layout.js';

const WALK_SPEED = 95;

/** Guests per second at attractiveness 1. */
export const BASE_SPAWN_RATE = 0.55;

/** Roll one guest kind by the kinds' weights (regulars most, students fewest). */
export function pickGuestKind(rng) {
  let roll = rng.next();
  for (const id of GUEST_KIND_IDS) {
    roll -= GUEST_KINDS[id].weight;
    if (roll < 0) return id;
  }
  return GUEST_KIND_IDS[0];
}

/**
 * A fresh guest at the gate, with a kind and a taste for one food type.
 * Tourists often arrive hungry for the day's trend dish; everyone else's
 * taste is their own. The hat colour is the kind's, so the crowd reads.
 */
export function makeCustomer(state, rng) {
  const vip = state.event === 'vip' && rng.chance(0.3);
  const kind = pickGuestKind(rng);
  const taste = kind === 'tourist' && rng.chance(0.5)
    ? state.trend
    : rng.pick(TREND_TYPES);
  return {
    x: GATE.x + rng.range(-30, 30),
    y: GATE.y,
    speed: WALK_SPEED * rng.range(0.85, 1.15),
    colour: GUEST_KINDS[kind].hat,
    kind,
    taste,
    vip,
    critic: false,
    mode: 'choose',
    target: -1,
    patience: 0,
    waited: 0,
    bob: rng.range(0, Math.PI * 2),
  };
}

/** The night critic at the gate: tastes the day's trend, patient, hard to impress. */
export function makeCritic(state, rng) {
  const guest = makeCustomer(state, rng);
  guest.critic = true;
  guest.vip = false;
  guest.kind = 'regular';
  guest.taste = state.trend;
  guest.colour = '#f2c14e';
  return guest;
}

/**
 * How long this building takes to serve one guest right now. A Cook is the
 * full speed help; any other assigned staffer still lends a hand.
 */
export function serviceTime(state, building) {
  const spec = BUILDINGS[building.type];
  let t = spec.service * LEVEL_SPEED[building.level - 1];
  if (building.staffRole === 'cook') t *= STAFF_SPEED;
  else if (building.staffed) t *= STAFF_HELP_SPEED;
  t *= edictOf(state).service;
  return t;
}

/**
 * How long this guest will wait at this building before giving up: the stall's
 * patience (rain shortens it, a Seating Terrace beside the stall lengthens it,
 * a Host lengthens it more) scaled by the guest's kind — students wait the
 * longest, tourists the shortest.
 */
export function patienceFor(state, index, guest) {
  const edict = edictOf(state);
  let p = BASE_PATIENCE * (0.7 + 0.3 * state.reputation);
  if (state.weather === 'rain') p *= RAIN_PATIENCE_FACTOR;
  if (seatingBeside(state, index)) {
    p += SEATING_PATIENCE_BONUS;
    if (state.weather === 'rain') p += RAIN_SEATING_BONUS * edict.rainSeatFactor;
    if (state.event === 'rain') p += 6;
  }
  const b = state.slots[index];
  if (b && b.staffRole === 'host') p += HOST_PATIENCE_BONUS;
  p += edict.patience;
  const kind = GUEST_KINDS[guest?.kind];
  return p * (kind ? kind.patience : 1);
}

/**
 * Score every selling building for this guest and pick the best: taste and the
 * day's trend pull (tourists chase the trend hardest), a neighbour synergy pair
 * pulls, a fair price for this guest's kind pulls (students weigh price
 * double), a long queue pushes away. Returns a slot index or -1 when nothing
 * is worth queueing for.
 */
export function chooseStall(state, guest) {
  let best = -1;
  let bestScore = 0.15;
  for (let i = 0; i < state.slots.length; i += 1) {
    const b = state.slots[i];
    if (!b || BUILDINGS[b.type].kind !== 'sell') continue;
    if (b.queue.length >= QUEUE_MAX) continue;
    let score = 0.5;
    if (b.type === guest.taste) score += 0.5;
    if (state.trend === b.type) score += guest.kind === 'tourist' ? 0.55 : 0.35;
    if (b.staffRole === 'hawker') score += edictOf(state).hawkerPull;
    score += synergyPairsAt(state, i).length * SYNERGY_PULL;
    const fair = willingnessFor(state, b, guest, i);
    const pricePull = Math.max(-0.6, Math.min(0.4, (fair - b.price) / Math.max(1, fair)));
    score += guest.kind === 'student' ? pricePull * 2 : pricePull;
    score -= b.queue.length * 0.12;
    if (b.stock <= 0) score -= 0.45;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

/** Walk a guest toward a point; true when arrived. */
function walkToward(guest, point, dt) {
  const dx = point.x - guest.x;
  const dy = point.y - guest.y;
  const dist = Math.hypot(dx, dy);
  const step = guest.speed * dt;
  if (dist <= step || dist < 2) {
    guest.x = point.x;
    guest.y = point.y;
    return true;
  }
  guest.x += (dx / dist) * step;
  guest.y += (dy / dist) * step;
  return false;
}

/** Move the market's reputation a little toward one guest's happiness. */
function nudgeReputation(state, happiness) {
  state.reputation += (happiness - state.reputation) * 0.02;
  state.reputation = Math.max(0.05, Math.min(1, state.reputation));
}

/** A guest gives up and heads home; the market feels it. */
function giveUp(state, guest) {
  guest.mode = 'leave';
  state.today.lost += 1;
  const stall = guest.target >= 0 ? state.slots[guest.target] : null;
  if (stall && BUILDINGS[stall.type].kind === 'sell') stall.todayLost += 1;
  nudgeReputation(state, 0.15);
}

/**
 * A guest defects to the rival cart's cheaper dish: counted at your stall's
 * price in the avoidable-loss audit (a fairer price recovers them), a small
 * reputation dent — they were fed, just not by you — and a floater at the
 * rival's pitch so the loss is seen where it happens.
 */
function defectToRival(state, guest) {
  guest.mode = 'rival';
  guest.target = -1;
  state.today.rivalLost = (state.today.rivalLost ?? 0) + 1;
  state.today.rivalLostValue = (state.today.rivalLostValue ?? 0) + rivalLossValue(state);
  nudgeReputation(state, 0.3);
  state.floaters.push({ x: RIVAL_SPOT.x, y: RIVAL_SPOT.y - 34, text: 'to rival', t: 0, vip: false });
}

/**
 * Advance every guest one step: choosing, walking, queueing, being served, leaving.
 * Completed sales land in state.money and state.today, and a coin floater pops.
 */
export function stepCustomers(state, rng, dt) {
  // Serving first, so a freed counter can take the next guest this same step.
  for (let i = 0; i < state.slots.length; i += 1) {
    const b = state.slots[i];
    if (!b || BUILDINGS[b.type].kind !== 'sell') continue;
    if (b.serving) {
      b.serveTimer -= dt;
      if (b.serveTimer <= 0) {
        const guest = b.serving;
        b.serving = null;
        const units = guest.vip ? 2 : (GUEST_KINDS[guest.kind]?.units ?? 1);
        const paid = b.price * units;
        b.stock -= units;
        let happiness = 0.6;
        const fair = willingnessFor(state, b, guest, i);
        if (b.price <= fair) happiness += 0.2;
        else if (b.price > fair * 1.3) happiness -= 0.3;
        happiness -= Math.min(0.3, guest.waited * 0.012);
        if (seatingBeside(state, i)) happiness += 0.1;
        if (b.staffRole === 'host') happiness += HOST_HAPPINESS_BONUS;
        happiness += 0.05 * (b.level - 1);
        happiness = Math.max(0, Math.min(1, happiness));
        // A happy guest tips on top of the bill (the critic never does): fair
        // prices, short waits, seating, a Host and levels pay in cash tonight.
        const tip = guest.critic ? 0 : tipFor(paid, happiness);
        state.money += paid + tip;
        state.today.revenue += paid;
        state.today.tips = (state.today.tips ?? 0) + tip;
        state.today.served += 1;
        if (state.today.kinds && state.today.kinds[guest.kind] !== undefined) {
          state.today.kinds[guest.kind] += 1;
        }
        b.todayRevenue += paid;
        b.todayTips = (b.todayTips ?? 0) + tip;
        b.todayServed += 1;
        b.lifeRevenue += paid;
        b.lifeTips = (b.lifeTips ?? 0) + tip;
        b.lifeServed += 1;
        nudgeReputation(state, happiness);
        const c = counterSpot(i);
        state.floaters.push({
          x: c.x, y: c.y - 26,
          text: tip > 0 ? `+$${paid} +$${tip} tip` : `+$${paid}`,
          t: 0, vip: guest.vip,
        });
        if (guest.critic) {
          const stars = criticStars(state, b, guest.waited, i);
          state.critic.stars = stars;
          state.critic.lastStars = stars;
          state.critic.stallName = BUILDINGS[b.type].name;
          state.reputation = Math.max(0.05, Math.min(1,
            state.reputation + (stars - 3) * 0.06));
          state.floaters.push({
            x: c.x, y: c.y - 52, text: `Critic ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`,
            t: 0, vip: true,
          });
          state.notices.push(`Critic rated ${BUILDINGS[b.type].name} ${stars}/5`);
        }
        guest.mode = 'leave';
      }
    } else if (b.queue.length > 0 && b.stock > 0) {
      const guest = b.queue.shift();
      // A guest priced far above their willingness may refuse at the counter.
      if (b.price > willingnessFor(state, b, guest, i) * 1.5 && rng.chance(0.5)) {
        giveUp(state, guest);
      } else {
        b.serving = guest;
        b.serveTimer = serviceTime(state, b);
        guest.mode = 'serve';
      }
    }
  }

  for (const guest of state.customers) {
    guest.bob += dt * 6;
    if (guest.mode === 'choose') {
      const defect = rivalDefectChance(state, guest);
      if (defect > 0 && rng.chance(defect)) {
        defectToRival(state, guest);
      } else {
        const target = chooseStall(state, guest);
        if (target === -1) {
          guest.mode = 'leave';
        } else {
          guest.target = target;
          guest.mode = 'walk';
          guest.patience = patienceFor(state, target, guest) * (guest.critic ? 1.6 : 1);
        }
      }
    } else if (guest.mode === 'rival') {
      if (walkToward(guest, RIVAL_SPOT, dt)) guest.mode = 'leave';
    } else if (guest.mode === 'walk') {
      const b = state.slots[guest.target];
      if (!b || b.queue.length >= QUEUE_MAX) {
        guest.mode = 'choose';
      } else if (walkToward(guest, queueSpot(guest.target, b.queue.length), dt)) {
        b.queue.push(guest);
        guest.mode = 'queue';
        guest.waited = 0;
      }
    } else if (guest.mode === 'queue') {
      const b = state.slots[guest.target];
      if (!b) {
        guest.mode = 'choose';
        continue;
      }
      const place = b.queue.indexOf(guest);
      if (place === -1) {
        guest.mode = 'choose';
        continue;
      }
      walkToward(guest, queueSpot(guest.target, place), dt);
      guest.waited += dt;
      if (guest.waited > guest.patience) {
        b.queue.splice(place, 1);
        giveUp(state, guest);
      }
    } else if (guest.mode === 'serve') {
      walkToward(guest, counterSpot(guest.target), dt);
    } else if (guest.mode === 'leave') {
      if (walkToward(guest, GATE, dt)) guest.mode = 'gone';
    }
  }
  state.customers = state.customers.filter((g) => g.mode !== 'gone');

  for (const f of state.floaters) f.t += dt;
  state.floaters = state.floaters.filter((f) => f.t < 1.1);
}
