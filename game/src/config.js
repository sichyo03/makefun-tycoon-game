// Senja Market Tycoon — every number the game runs on, in one place: the plot, the
// seven building types with their costs, the day clock, staff wages, the five nightly
// events, and the win goal. Nothing here touches the DOM, so the whole simulation can
// be stepped and tested headlessly.

/** Logical canvas size the renderer draws to (the screenshots are taken at this size). */
export const VIEW = { width: 1280, height: 720 };

/** The plot: 5 columns by 3 rows of buildable slots, 15 in all. */
export const PLOT = { cols: 5, rows: 3, slots: 15 };

/** Fixed simulation step, seconds. */
export const STEP = 1 / 60;

/** One market day runs 17:00 to 23:00 and lasts this many seconds of play. */
export const DAY_SECONDS = 100;
export const DAY_START_HOUR = 17;
export const DAY_END_HOUR = 23;

/** Money the player starts with, the daily rent, and the staff wage per day. */
export const START_MONEY = 600;
export const DAILY_RENT = 40;
export const STAFF_WAGE = 25;
export const MAX_STAFF = 6;

/** Win: reach this net worth (cash plus building value) by the end of day 30. */
export const GOAL_NET_WORTH = 6000;
export const GOAL_DAY = 30;

/** Building levels run 1..3; each level is faster and holds more stock. */
export const MAX_LEVEL = 3;
export const LEVEL_SPEED = [1, 0.85, 0.7];
export const LEVEL_CAPACITY = [20, 35, 55];
export const UPGRADE_COST_RATE = [0, 0.7, 1.4];
export const DEMOLISH_REFUND = 0.4;

/** Restock is bought in batches of this many units. */
export const RESTOCK_BATCH = 10;
/** Unsold perishable stock spoils overnight; a Storage Shed cuts the loss. */
export const SPOILAGE_RATE = 0.2;
export const SPOILAGE_WITH_SHED = 0.05;
/** A Storage Shed also adds this much stock capacity to every selling building. */
export const SHED_CAPACITY_BONUS = 15;

/** Customer patience in a queue, in seconds, before they walk away unhappy. */
export const BASE_PATIENCE = 18;
export const SEATING_PATIENCE_BONUS = 8;
/** A staffed building serves this much faster (time multiplier). */
export const STAFF_SPEED = 0.62;

/**
 * The seven building types. Selling types carry a price, a per-unit stock cost and a
 * service time; support types change the market around them instead of selling.
 */
export const BUILDINGS = {
  snack: {
    name: 'Snack Stall', kind: 'sell', cost: 120, price: 6, stockCost: 2, service: 2.2,
    blurb: 'Fried snacks, quick and cheap.',
  },
  noodle: {
    name: 'Noodle Kitchen', kind: 'sell', cost: 260, price: 11, stockCost: 4, service: 3.4,
    blurb: 'Slow-cooked bowls, fat margins.',
  },
  drink: {
    name: 'Drink Cart', kind: 'sell', cost: 90, price: 4, stockCost: 1, service: 1.4,
    blurb: 'Iced drinks, served in a blink.',
  },
  dessert: {
    name: 'Dessert Stand', kind: 'sell', cost: 180, price: 8, stockCost: 3, service: 2.6,
    blurb: 'Sweet cakes and shaved ice.',
  },
  seating: {
    name: 'Seating Terrace', kind: 'support', cost: 140,
    blurb: 'Tables beside a stall: longer patience, happier guests.',
  },
  lantern: {
    name: 'Lantern Garden', kind: 'support', cost: 160,
    blurb: 'Glowing lanterns draw a bigger crowd.',
  },
  shed: {
    name: 'Storage Shed', kind: 'support', cost: 200,
    blurb: 'More stock room, far less spoilage.',
  },
};
export const BUILDING_IDS = Object.keys(BUILDINGS);

/** The five nightly events; one is rolled at each day start (or none). */
export const EVENTS = {
  none: { name: 'A calm evening', footfall: 1, spend: 1, blurb: 'Nothing special tonight.' },
  rain: { name: 'Rainy night', footfall: 0.6, spend: 0.9, blurb: 'Fewer visitors; seating keeps them dry and patient.' },
  festival: { name: 'Festival night', footfall: 1.8, spend: 1.1, blurb: 'The lane is packed — stock up!' },
  vip: { name: 'VIP visitors', footfall: 0.9, spend: 1.7, blurb: 'Big spenders, but picky about price and waits.' },
  supplier: { name: 'Supplier sale', footfall: 1, spend: 1, blurb: 'Restocking costs half today.' },
};
export const EVENT_IDS = Object.keys(EVENTS);

/** Each day one food type is the trend and guests pay more for it. */
export const TREND_MULTIPLIER = 1.5;
export const TREND_TYPES = ['snack', 'noodle', 'drink', 'dessert'];
