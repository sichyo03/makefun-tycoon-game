// Senja Market Tycoon — every number the game runs on, in one place: the plot, the
// ten building types with their costs, the seven neighbour synergy pairs, the day
// clock, staff wages, the five nightly events, the four weathers, the four guest
// kinds, the critic-night review cycle, guest tips and the day-end star rating,
// the rival cart's nightly undercut, the tomorrow forecast, the three-season
// campaign calendar, the eight campaign medals, the six daily edicts, the three
// season supplier contracts, and the win goal.
// Nothing here touches the DOM, so the whole simulation can be stepped and tested
// headlessly.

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
/** Bank loan: borrow once, interest every night until repaid (L key). */
export const LOAN_AMOUNT = 400;
export const LOAN_INTEREST = 6;
export const STAFF_WAGE = 25;
export const MAX_STAFF = 6;

/**
 * The three staff roles. A Cook is the old hands-on help: the stall serves 38%
 * faster. A Host works the queue: guests at that stall wait longer and leave
 * happier. A Hawker calls the lane in: guests prefer that stall and will pay
 * more there. Wages differ, so who stands where is a real nightly decision —
 * a Hawker on the trend stall before a festival, a Host where queues form,
 * Cooks where the line is longest.
 */
export const STAFF_ROLES = {
  cook: { name: 'Cook', wage: 25, blurb: 'serves 38% faster' },
  host: { name: 'Host', wage: 22, blurb: 'guests wait longer, leave happier' },
  hawker: { name: 'Hawker', wage: 28, blurb: 'guests prefer this stall, pay more' },
};
export const STAFF_ROLE_IDS = Object.keys(STAFF_ROLES);
/** Extra seconds a guest will wait at a Host's stall. */
export const HOST_PATIENCE_BONUS = 10;
/** Happiness a Host adds to every guest served at their stall. */
export const HOST_HAPPINESS_BONUS = 0.08;
/** Willingness multiplier at a Hawker's stall. */
export const HAWKER_WILLINGNESS = 1.15;
/** Stall-choice pull a Hawker adds when guests pick where to queue. */
export const HAWKER_PULL = 0.15;
/** Any assigned staffer helps a little; a Cook helps most (service multiplier). */
export const STAFF_HELP_SPEED = 0.85;

/** Win: reach this net worth (cash plus building value) by the end of day 30. */
export const GOAL_NET_WORTH = 6000;
export const GOAL_DAY = 30;

/** Building levels run 1..4; each level is faster and holds more stock. */
export const MAX_LEVEL = 4;
export const LEVEL_SPEED = [1, 0.85, 0.7, 0.58];
export const LEVEL_CAPACITY = [20, 35, 55, 80];
export const UPGRADE_COST_RATE = [0, 0.7, 1.4, 2.1];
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
 * The ten building types. Selling types carry a price, a per-unit stock cost and a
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
  grill: {
    name: 'Grill Corner', kind: 'sell', cost: 220, price: 9, stockCost: 3, service: 3.0,
    blurb: 'Charcoal satay, smoky and slow.',
  },
  coffee: {
    name: 'Coffee Cart', kind: 'sell', cost: 110, price: 5, stockCost: 2, service: 1.8,
    blurb: 'Hot coffee for the night crowd.',
  },
  fruit: {
    name: 'Fruit Stall', kind: 'sell', cost: 100, price: 5, stockCost: 2, service: 1.6,
    blurb: 'Cut fruit, fresh and quick.',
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

/**
 * The seven neighbour synergy pairs: two selling stalls built side by side (slots
 * sharing an edge) whose food belongs together lift each other — guests will pay
 * 10% more at either stall and drift toward the pair when choosing where to queue.
 * Pairs stack: a Drink Cart between a Noodle Kitchen and a Dessert Stand earns
 * both bonuses. Placement is therefore a decision that compounds with prices,
 * staffing and the forecast — pair the trend stall before a festival night.
 * Pairs are drawn as gold links on the plot and counted on the profit screen.
 */
export const SYNERGIES = [
  { types: ['noodle', 'drink'], name: 'Broth & Brew', blurb: 'Noodles with a cold drink beside them.' },
  { types: ['drink', 'dessert'], name: 'Sweet Sip', blurb: 'Iced drinks beside the cakes.' },
  { types: ['snack', 'dessert'], name: 'Sweet & Savoury', blurb: 'Fried snacks beside something sweet.' },
  { types: ['snack', 'noodle'], name: 'Lane Classics', blurb: 'The two lane staples side by side.' },
  { types: ['grill', 'drink'], name: 'Grill & Chill', blurb: 'Smoky satay with something cold beside it.' },
  { types: ['coffee', 'dessert'], name: 'Coffee & Cake', blurb: 'Hot coffee beside the sweet stand.' },
  { types: ['fruit', 'drink'], name: 'Fresh Press', blurb: 'Cut fruit beside the iced drinks.' },
];
/** Willingness multiplier each active pair grants both of its stalls. */
export const SYNERGY_WILLINGNESS = 1.1;
/** Stall-choice pull each active pair adds when guests pick where to queue. */
export const SYNERGY_PULL = 0.1;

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
export const TREND_TYPES = ['snack', 'noodle', 'drink', 'dessert', 'grill', 'coffee', 'fruit'];

/**
 * The four guest kinds in the lane. Regulars are the baseline. Families buy two
 * at a time and wait patiently. Tourists pay well and chase the trend dish but
 * will not queue long. Students count every coin and wait the longest, so a
 * cheap stall with a long queue still earns from them. Each kind is drawn at
 * its own size with its own hat colour, so tonight's crowd reads in the lane.
 */
export const GUEST_KINDS = {
  regular: {
    name: 'Regular', weight: 0.45, patience: 1, spend: 1, units: 1, size: 12,
    hat: '#e4572e', blurb: 'The neighbourhood crowd.',
  },
  family: {
    name: 'Family', weight: 0.2, patience: 1.3, spend: 1, units: 2, size: 15,
    hat: '#7fb069', blurb: 'Buys for two, waits happily.',
  },
  tourist: {
    name: 'Tourist', weight: 0.2, patience: 0.8, spend: 1.3, units: 1, size: 13,
    hat: '#f2c14e', blurb: 'Pays well, chases the trend, short queue only.',
  },
  student: {
    name: 'Student', weight: 0.15, patience: 1.4, spend: 0.8, units: 1, size: 11,
    hat: '#2e86ab', blurb: 'Counts every coin, waits the longest.',
  },
};
export const GUEST_KIND_IDS = Object.keys(GUEST_KINDS);

/**
 * The four weathers, rolled independently of the nightly event and forecast a day
 * ahead like it: rain thins the crowd and shortens patience unless guests can sit
 * dry, a heatwave makes iced drinks dear, and high wind halves the Lantern
 * Gardens' pull. Weather is drawn on the lane — rain streaks, a heat glow,
 * wind-blown leaves — so tonight's sky is read at a glance.
 */
export const WEATHERS = {
  clear: { name: 'Clear', footfall: 1, blurb: 'A mild, clear evening.' },
  rain: { name: 'Rain', footfall: 0.75, blurb: 'Rain thins the crowd; seating keeps guests dry.' },
  heat: { name: 'Heatwave', footfall: 1.1, blurb: 'A hot night — iced drinks sell dear.' },
  wind: { name: 'High wind', footfall: 0.9, blurb: 'Lanterns sway; their pull is halved.' },
};
export const WEATHER_IDS = Object.keys(WEATHERS);
/** Willingness multiplier for drinks on a heatwave night. */
export const HEAT_DRINK_MULTIPLIER = 1.4;
/** Patience multiplier in the rain before seating is counted. */
export const RAIN_PATIENCE_FACTOR = 0.85;
/** Extra patience seconds a Seating Terrace grants in the rain (dry tables). */
export const RAIN_SEATING_BONUS = 8;
/** Fraction of a Lantern Garden's pull that survives high wind. */
export const WIND_LANTERN_FACTOR = 0.5;

/**
 * Critic nights: every third evening a reviewer walks the lane late, eats at one
 * stall, and rates it 1-5 stars on price fairness, wait, level and seating. The
 * stars move reputation at once and scale the next days' footfall until the next
 * review — a bad night you could have avoided by pricing fair and staffing up.
 */
export const CRITIC_EVERY = 3;
/** Fraction of the day elapsed when the critic arrives (about 21:20). */
export const CRITIC_AT = 0.72;
/** Footfall multiplier the morning after a review, indexed by stars (1..5). */
export const CRITIC_FOOTFALL = [0, 0.8, 0.9, 1, 1.18, 1.35];

/**
 * Guest tips and the day-end star rating — the feel layer that prices a happy
 * lane. A guest who leaves happy tips on top of the bill (a joyful guest tips
 * more), so fair prices, short queues, seating, a Host and upgraded stalls pay
 * in cash the same night, not only in reputation. Tips land in the till at
 * once, show on the coin floater, and settle as their own ledger line. At day
 * end the whole night is rated 1-5 stars from its net profit, guests served
 * vs lost, and avoidable loss — the rating the profit screen prints large, so
 * a good night and a bad month you could have avoided both read at a glance.
 * The critic never tips: the review is the verdict, not the purse.
 */
/** Happiness at or above which a served guest tips. */
export const TIP_HAPPY = 0.75;
/** Tip as a share of the bill for a happy guest. */
export const TIP_RATE = 0.15;
/** Happiness at or above which a served guest tips generously. */
export const TIP_JOYFUL = 0.9;
/** Tip as a share of the bill for a joyful guest. */
export const TIP_JOYFUL_RATE = 0.25;

/**
 * The rival cart: from Day 2 a rival stall parks at the lane's edge selling one
 * dish a night at its own rolled price — forecast a day ahead like the event,
 * trend and weather, so tomorrow's undercut can be answered tonight (match the
 * price, upgrade the stall, put a Hawker on it). A guest hungry for the rival's
 * dish may defect when the rival is cheaper than your cheapest stall of that
 * type; students, who count every coin, defect most readily. Defectors are
 * priced at your stall's price in the avoidable-loss audit — money left on the
 * lane that a fairer price recovers. The critic never defects: the review is
 * of your lane, not the rival's.
 */
/** First day the rival cart trades (Day 1 is yours alone). */
export const RIVAL_FROM_DAY = 2;
/** The rival's name on its sign, banner and profit screen. */
export const RIVAL_NAME = 'Rival Cart';
/** Rival price factor band against the dish's base price: 0.70x to 1.15x. */
export const RIVAL_PRICE_MIN_FACTOR = 0.7;
export const RIVAL_PRICE_SPAN = 0.45;
/** Defect chance per unit of relative undercut (gap / your price). */
export const RIVAL_DEFECT_SLOPE = 1.2;
/** Defect chance cap before the student bonus. */
export const RIVAL_DEFECT_MAX = 0.6;
/** Extra defect chance for students, who weigh price double. */
export const RIVAL_STUDENT_BONUS = 0.15;
/** Defect chance hard cap with every bonus counted. */
export const RIVAL_DEFECT_CAP = 0.75;

/**
 * Tomorrow forecast: at each day start the next night's event and trend dish are
 * rolled ahead and shown to the player (banner, ledger, profit screen), so stock,
 * prices, staffing and upgrades can be planned a day ahead — restock before a
 * festival, hold restocking for a supplier sale, staff up for a critic night.
 * The forecast is exact (the rolled night is the night that arrives); its crowd
 * band previews tomorrow's footfall from today's lanterns, reputation and the
 * critic's last review. Bands split that preview: Quiet, Normal, Busy, Packed.
 */
export const FORECAST_QUIET_MAX = 0.85;
export const FORECAST_BUSY_MIN = 1.25;
export const FORECAST_PACKED_MIN = 1.7;

/**
 * Nights rolled ahead for the forecast outlook: tomorrow in full, plus the
 * four nights after it as a crowd-band strip, so a festival three nights out
 * or a Monsoon turn next week can be stocked, staffed and priced for today.
 * Every rolled night is exact — the outlook is the week that arrives.
 */
export const OUTLOOK_NIGHTS = 5;

/**
 * The three-season campaign calendar: 30 days in three 10-day seasons, each with
 * its own crowd, purse and sky, so early building choices pay off differently
 * later — seating and a shed bought in the Lantern weeks earn their keep when
 * the Monsoon rains arrive, and stock, staff and upgrades must be ready before
 * the Festival finish. Weather is rolled with the season's weights (the
 * forecast rolls tomorrow's weather with tomorrow's season, so it stays exact).
 * The sky tint shifts with the season, so the campaign arc reads in a frame.
 */
export const SEASON_LENGTH = 10;
export const SEASONS = {
  lantern: {
    name: 'Lantern Season', footfall: 1, spend: 1,
    weatherWeights: { clear: 0.45, rain: 0.2, heat: 0.2, wind: 0.15 },
    skyTop: '#241d4d', skyMid: '#463a7d', skyLow: '#6d5aa8',
    blurb: 'Mild opening weeks — learn the lane.',
  },
  monsoon: {
    name: 'Monsoon Season', footfall: 0.9, spend: 1,
    weatherWeights: { clear: 0.25, rain: 0.45, heat: 0.1, wind: 0.2 },
    skyTop: '#1c2438', skyMid: '#33415e', skyLow: '#4d5f7a',
    blurb: 'Rainy weeks — seating and a shed pay off.',
  },
  festival: {
    name: 'Festival Season', footfall: 1.2, spend: 1.1,
    weatherWeights: { clear: 0.5, rain: 0.15, heat: 0.25, wind: 0.1 },
    skyTop: '#2e1a3d', skyMid: '#5a2f5e', skyLow: '#8a5a6d',
    blurb: 'The big finish — crowds spend freely.',
  },
};
export const SEASON_IDS = Object.keys(SEASONS);

/**
 * The eight campaign medals: run-long milestones the profit screen counts, so
 * the 30 days chase more than cash alone — a full lane, a packed night, a
 * five-star verdict, a clean sweep with nothing wasted, a web of synergy
 * pairs, a full tip jar, the critic won over, and halfway to the goal. Each
 * medal is checked against the settled ledgers and the standing plot, never
 * estimated; once earned it stays earned for the run.
 */
export const MEDALS = [
  { id: 'full-lane', name: 'Full Lane', blurb: '10 buildings standing at once' },
  { id: 'crowd-pleaser', name: 'Crowd Pleaser', blurb: '80 guests served in one night' },
  { id: 'five-star-night', name: 'Five-Star Night', blurb: 'a night rated 5 stars' },
  { id: 'critics-favourite', name: "Critic's Favourite", blurb: 'a 5-star critic review' },
  { id: 'clean-sweep', name: 'Clean Sweep', blurb: '$0 avoidable loss with 50+ served' },
  { id: 'synergy-web', name: 'Synergy Web', blurb: '6 synergy pairs active' },
  { id: 'tip-jar', name: 'Tip Jar', blurb: '$100 in tips in one night' },
  { id: 'halfway-rich', name: 'Halfway Rich', blurb: 'net worth $3,000 (half the goal)' },
];
export const MEDAL_IDS = MEDALS.map((m) => m.id);
/** Buildings standing at once for the Full Lane medal. */
export const MEDAL_FULL_LANE = 10;
/** Guests served in one night for the Crowd Pleaser medal. */
export const MEDAL_CROWD_SERVED = 80;
/** Guests served on a $0-avoidable-loss night for the Clean Sweep medal. */
export const MEDAL_CLEAN_SERVED = 50;
/** Active synergy pairs for the Synergy Web medal. */
export const MEDAL_SYNERGY_PAIRS = 6;
/** Tips in one night for the Tip Jar medal. */
export const MEDAL_TIPS_NIGHT = 100;
/** Net worth for the Halfway Rich medal (half of GOAL_NET_WORTH). */
export const MEDAL_HALFWAY_WORTH = 3000;

/**
 * The six daily edicts: one policy the market runs under tonight, picked each
 * morning from the three on offer (the offers rotate by day, so tonight's
 * forecast — festival, rain, a critic, the rival's undercut — argues for a
 * different edict every night). Every edict trades one number against another:
 * a bigger crowd for higher rent, cheaper stock for more spoilage, faster
 * service for dearer wages. Picking none is always allowed. Effects are
 * multipliers (1 = no change) plus flat adders, applied in economy.js,
 * customers.js and world.js; the chosen edict is named in the banner, the
 * ledger panel and the profit screen, and snapshotted into the day's ledger.
 */
export const EDICTS = [
  {
    id: 'lantern-bonus', name: 'Lantern Bonus', short: 'Lantern',
    blurb: '+15% crowd, +$20 rent',
    footfall: 1.15, spend: 1, service: 1, wages: 1, restock: 1, spoil: 1,
    rentAdd: 20, patience: 0, rainSeatFactor: 1,
    hawkerWillingness: HAWKER_WILLINGNESS, hawkerPull: HAWKER_PULL,
  },
  {
    id: 'fair-price', name: 'Fair-Price Pledge', short: 'Fair-Price',
    blurb: 'guests pay less, wait longer',
    footfall: 1, spend: 0.92, service: 1, wages: 1, restock: 1, spoil: 1,
    rentAdd: 0, patience: 6, rainSeatFactor: 1,
    hawkerWillingness: HAWKER_WILLINGNESS, hawkerPull: HAWKER_PULL,
  },
  {
    id: 'night-owl', name: 'Night-Owl Hours', short: 'Night-Owl',
    blurb: 'serve 10% faster, wages +25%',
    footfall: 1, spend: 1, service: 0.9, wages: 1.25, restock: 1, spoil: 1,
    rentAdd: 0, patience: 0, rainSeatFactor: 1,
    hawkerWillingness: HAWKER_WILLINGNESS, hawkerPull: HAWKER_PULL,
  },
  {
    id: 'bulk-buy', name: 'Bulk Buy', short: 'Bulk Buy',
    blurb: 'stock −20%, spoilage up',
    footfall: 1, spend: 1, service: 1, wages: 1, restock: 0.8, spoil: 1.6,
    rentAdd: 0, patience: 0, rainSeatFactor: 1,
    hawkerWillingness: HAWKER_WILLINGNESS, hawkerPull: HAWKER_PULL,
  },
  {
    id: 'dry-tables', name: 'Dry-Tables Drive', short: 'Dry-Tables',
    blurb: 'dry tables in rain, thinner crowd',
    footfall: 0.95, spend: 1, service: 1, wages: 1, restock: 1, spoil: 1,
    rentAdd: 0, patience: 0, rainSeatFactor: 2,
    hawkerWillingness: HAWKER_WILLINGNESS, hawkerPull: HAWKER_PULL,
  },
  {
    id: 'hawker-licence', name: "Hawker's Licence", short: "Hawker's",
    blurb: 'hawkers pull harder, wages +10%',
    footfall: 1, spend: 1, service: 1, wages: 1.1, restock: 1, spoil: 1,
    rentAdd: 0, patience: 0, rainSeatFactor: 1,
    hawkerWillingness: 1.3, hawkerPull: 0.25,
  },
];
export const EDICT_IDS = EDICTS.map((e) => e.id);
/** How many edicts are on offer each morning (the player picks one or none). */
export const EDICT_OFFERS_PER_DAY = 3;

/**
 * The three season supplier contracts: one supply deal the market runs under
 * for a whole 10-day season, picked with the C key and lapsing when the season
 * turns (pick anew each season, or none). Where an edict trades one number
 * against another for a single night, a contract commits the season: fresh
 * stock costs more but spoils less and guests pay a little more for it, bulk
 * stock is cheap but spoils fast, and a steady wholesaler calms the bills for
 * a small premium on stock. The right contract argues with the season ahead —
 * bulk with a shed before the Monsoon, fresh for the Festival finish — and
 * stacks with tonight's edict. Effects are multipliers (1 = no change) plus a
 * rent adder, applied in economy.js and world.js; the active contract is named
 * in the banner, the ledger panel and the profit screen, and snapshotted into
 * each day's ledger.
 */
export const CONTRACTS = [
  {
    id: 'fresh-supply', name: 'Fresh Supply', short: 'Fresh',
    blurb: 'fresh, dearer, less spoilage',
    restock: 1.15, spoil: 0.5, spend: 1.05, wages: 1, rentAdd: 0,
  },
  {
    id: 'bulk-supply', name: 'Bulk Supply', short: 'Bulk',
    blurb: 'cheap stock, more spoilage',
    restock: 0.75, spoil: 1.5, spend: 1, wages: 1, rentAdd: 0,
  },
  {
    id: 'steady-supply', name: 'Steady Supply', short: 'Steady',
    blurb: 'calm bills, dearer stock',
    restock: 1.05, spoil: 1, spend: 1, wages: 0.9, rentAdd: -10,
  },
];
export const CONTRACT_IDS = CONTRACTS.map((c) => c.id);

/** The season a 1-based day belongs to (days past 30 stay in the last season). */
export function seasonForDay(day) {
  const index = Math.min(SEASON_IDS.length - 1, Math.max(0, Math.floor((day - 1) / SEASON_LENGTH)));
  return SEASON_IDS[index];
}

/** 1-based day within its season (1..10). */
export function seasonDay(day) {
  return ((day - 1) % SEASON_LENGTH) + 1;
}

/** Days left in the season including today (1 on the season's last day). */
export function daysLeftInSeason(day) {
  return SEASON_LENGTH - seasonDay(day) + 1;
}
