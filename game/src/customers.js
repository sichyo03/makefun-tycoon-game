// The guests of Senja Market: they arrive at the gate, pick a stall by taste, price
// and queue length, wait their turn, pay (a coin pops over the counter), and leave
// happy or not. Their happiness feeds the market's reputation, which feeds tomorrow's
// crowd — the loop the whole game turns on.
import {
  BASE_PATIENCE, BUILDINGS, LEVEL_SPEED, SEATING_PATIENCE_BONUS, STAFF_SPEED,
} from './config.js';
import { seatingBeside, willingness } from './economy.js';
import { GATE, QUEUE_MAX, counterSpot, queueSpot } from './layout.js';

const WALK_SPEED = 95;
const HAT_COLOURS = ['#e4572e', '#2e86ab', '#f2c14e', '#7fb069', '#bc4b8c', '#5b8e7d', '#d95d39'];

/** Guests per second at attractiveness 1. */
export const BASE_SPAWN_RATE = 0.55;

/** A fresh guest at the gate, with a taste for one food type. */
export function makeCustomer(state, rng) {
  const vip = state.event === 'vip' && rng.chance(0.3);
  return {
    x: GATE.x + rng.range(-30, 30),
    y: GATE.y,
    speed: WALK_SPEED * rng.range(0.85, 1.15),
    colour: rng.pick(HAT_COLOURS),
    taste: rng.pick(['snack', 'noodle', 'drink', 'dessert']),
    vip,
    mode: 'choose',
    target: -1,
    patience: 0,
    waited: 0,
    bob: rng.range(0, Math.PI * 2),
  };
}

/** How long this building takes to serve one guest right now. */
export function serviceTime(state, building) {
  const spec = BUILDINGS[building.type];
  let t = spec.service * LEVEL_SPEED[building.level - 1];
  if (building.staffed) t *= STAFF_SPEED;
  return t;
}

/** How long a guest will wait at this building before giving up. */
export function patienceFor(state, index) {
  let p = BASE_PATIENCE * (0.7 + 0.3 * state.reputation);
  if (seatingBeside(state, index)) p += SEATING_PATIENCE_BONUS;
  if (state.event === 'rain' && seatingBeside(state, index)) p += 6;
  return p;
}

/**
 * Score every selling building for this guest and pick the best: taste and the day's
 * trend pull, a fair price pulls, a long queue pushes away. Returns a slot index
 * or -1 when nothing is worth queueing for.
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
    if (state.trend === b.type) score += 0.35;
    const fair = willingness(state, b);
    score += Math.max(-0.6, Math.min(0.4, (fair - b.price) / Math.max(1, fair)));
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
  nudgeReputation(state, 0.15);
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
        const units = guest.vip ? 2 : 1;
        const paid = b.price * units;
        b.stock -= units;
        state.money += paid;
        state.today.revenue += paid;
        state.today.served += 1;
        let happiness = 0.6;
        const fair = willingness(state, b);
        if (b.price <= fair) happiness += 0.2;
        else if (b.price > fair * 1.3) happiness -= 0.3;
        happiness -= Math.min(0.3, guest.waited * 0.012);
        if (seatingBeside(state, i)) happiness += 0.1;
        happiness += 0.05 * (b.level - 1);
        nudgeReputation(state, Math.max(0, Math.min(1, happiness)));
        const c = counterSpot(i);
        state.floaters.push({ x: c.x, y: c.y - 26, text: `+$${paid}`, t: 0, vip: guest.vip });
        guest.mode = 'leave';
      }
    } else if (b.queue.length > 0 && b.stock > 0) {
      const guest = b.queue.shift();
      // A guest priced far above their willingness may refuse at the counter.
      if (b.price > willingness(state, b) * 1.5 && rng.chance(0.5)) {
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
      const target = chooseStall(state, guest);
      if (target === -1) {
        guest.mode = 'leave';
      } else {
        guest.target = target;
        guest.mode = 'walk';
        guest.patience = patienceFor(state, target);
      }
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
