// Boot and the one loop: input events are drained every frame, the world advances
// in fixed 1/60 s steps (multiplied by the speed setting), and the renderer paints
// what is there. Screens: title, play, paused, the day-end profit ledger, and the
// game-over screen (goal reached, bankrupt, or out of days).
//
// ?seed=N fixes the market's randomness. ?shot=cover|plot|staff|profit (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { createAudio } from './audio.js';
import { BUILDINGS, BUILDING_IDS, GOAL_DAY, GOAL_NET_WORTH, PLOT, STEP } from './config.js';
import { contractOf, edictOf, outcome } from './economy.js';
import { createInput, inside } from './input.js';
import { slotAt } from './layout.js';
import { createRandom } from './random.js';
import {
  SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_PROFIT, SCREEN_TITLE,
  createRenderer, hudButtons, panelButtons,
} from './render.js';
import { stageShot } from './shots.js';
import {
  EVENT_DAY_END, adjustPrice, assign, build, closeDay, createWorld, cycleContract,
  cycleEdict, demolish, fire, hire, nextDay, restock, stepWorld, toggleLoan, upgrade,
} from './world.js';

const MAX_FRAME = 0.25;
const MESSAGE_SECONDS = 2.6;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  const ui = { selected: -1, panel: 'build', cursor: 0, message: '', speed: 1, sound: true, overTitle: '', overText: '' };
  let messageT = 0;
  let accumulator = 0;
  let last = performance.now();
  // Sound hooks watch the simulation's own counters: a served guest chimes
  // the coin, a fresh critic review stings, a defection to the rival blips.
  let heardDay = 0;
  let heardServed = 0;
  let heardCriticStars = 0;
  let heardRivalLost = 0;

  function say(message) {
    ui.message = message;
    messageT = MESSAGE_SECONDS;
    announce(message);
  }

  function startMarket() {
    screen = SCREEN_PLAY;
    say(`Day ${world.state.day} — build your first stall.`);
  }

  function finishRun(kind) {
    screen = SCREEN_OVER;
    if (kind === 'won') {
      ui.overTitle = 'Market Tycoon!';
      ui.overText = `Net worth $${GOAL_NET_WORTH.toLocaleString('en-US')} reached — the lane is yours.`;
    } else if (kind === 'bankrupt') {
      ui.overTitle = 'Bankrupt';
      ui.overText = 'The till is empty and the lanterns go dark.';
    } else {
      ui.overTitle = 'Out of days';
      ui.overText = `Day ${GOAL_DAY} ended short of the $${GOAL_NET_WORTH.toLocaleString('en-US')} goal.`;
    }
    announce(ui.overTitle);
  }

  function dismissProfit() {
    const kind = outcome(world.state);
    if (kind) finishRun(kind);
    else {
      nextDay(world.state, world.rng);
      screen = SCREEN_PLAY;
      say(`Day ${world.state.day} opens.`);
    }
  }

  function restart() {
    world = createWorld(createRandom(seed + world.state.day + 1));
    ui.selected = -1;
    ui.panel = 'build';
    ui.cursor = 0;
    heardDay = 0;
    heardServed = 0;
    heardCriticStars = 0;
    heardRivalLost = 0;
    screen = SCREEN_TITLE;
    announce('Senja Market Tycoon. Click or press Space to open the market.');
  }

  function selectSlot(index) {
    ui.selected = index;
    ui.cursor = index;
    ui.panel = world.state.slots[index] ? 'building' : 'build';
  }

  function cycleAssign(staffIndex) {
    const state = world.state;
    const member = state.staff[staffIndex];
    if (!member) return;
    const options = [-1];
    state.slots.forEach((slot, i) => {
      if (slot && BUILDINGS[slot.type].kind === 'sell') options.push(i);
    });
    const at = options.indexOf(member.slot);
    assign(state, staffIndex, options[(at + 1) % options.length]);
    say(`${member.name} assigned.`);
  }

  function applyButton(id) {
    const state = world.state;
    audio.unlock();
    if (id === 'sound') {
      ui.sound = audio.toggle();
      say(ui.sound ? 'Sound on.' : 'Sound off.');
      if (ui.sound) audio.buttonTick();
    } else if (id === 'pause') {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (id === 'speed') {
      ui.speed = ui.speed >= 3 ? 1 : ui.speed + 1;
      say(`Speed ${ui.speed}x`);
      audio.buttonTick();
    } else if (id === 'endday') {
      closeDay(state);
      screen = SCREEN_PROFIT;
      announce('Day settled. Profit ledger open.');
      audio.dayEndJingle();
    } else if (id === 'tab:context') {
      ui.panel = ui.selected >= 0 && state.slots[ui.selected] ? 'building' : 'build';
    } else if (id === 'tab:staff') {
      ui.panel = 'staff';
    } else if (id === 'tab:ledger') {
      ui.panel = 'ledger';
    } else if (id.startsWith('build:')) {
      const type = id.slice('build:'.length);
      if (ui.selected >= 0 && build(state, ui.selected, type)) {
        ui.panel = 'building';
        say(`Built ${BUILDINGS[type].name} −$${BUILDINGS[type].cost}`);
        audio.buildThock();
      } else say('Not enough money.');
    } else if (id === 'price-' || id === 'price+') {
      adjustPrice(state, ui.selected, id === 'price+' ? 1 : -1);
      audio.buttonTick();
    } else if (id === 'restock') {
      say(restock(state, ui.selected) ? 'Restocked +10.' : 'Cannot restock (full or broke).');
      audio.buttonTick();
    } else if (id === 'autorestock') {
      const b = state.slots[ui.selected];
      if (b) b.autoRestock = !b.autoRestock;
      audio.buttonTick();
    } else if (id === 'upgrade') {
      const done = upgrade(state, ui.selected);
      say(done ? 'Upgraded!' : 'Cannot upgrade.');
      if (done) audio.upgradeChime();
    } else if (id === 'demolish') {
      if (demolish(state, ui.selected)) {
        ui.panel = 'build';
        say('Demolished (40% refund).');
        audio.buildThock();
      }
    } else if (id === 'hire') {
      say(hire(state) ? 'Staff hired.' : 'Staff roster is full.');
      audio.buttonTick();
    } else if (id.startsWith('assign:')) {
      cycleAssign(Number(id.slice('assign:'.length)));
    } else if (id.startsWith('fire:')) {
      fire(state, Number(id.slice('fire:'.length)));
      say('Staff let go.');
    }
  }

  function handleClick(x, y) {
    audio.unlock();
    if (screen === SCREEN_TITLE) {
      startMarket();
      return;
    }
    if (screen === SCREEN_PROFIT) {
      dismissProfit();
      return;
    }
    if (screen === SCREEN_OVER) {
      restart();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    for (const b of hudButtons(ui)) {
      if (inside(x, y, b)) {
        applyButton(b.id);
        return;
      }
    }
    for (const b of panelButtons(world.state, ui)) {
      if (!b.disabled && inside(x, y, b)) {
        applyButton(b.id);
        return;
      }
    }
    const slot = slotAt(x, y);
    if (slot >= 0) selectSlot(slot);
  }

  function handleKey(key) {
    audio.unlock();
    if (screen === SCREEN_TITLE && (key === ' ' || key === 'Enter')) {
      startMarket();
      return;
    }
    if (screen === SCREEN_PROFIT && (key === ' ' || key === 'Enter')) {
      dismissProfit();
      return;
    }
    if (screen === SCREEN_OVER && (key === ' ' || key === 'Enter')) {
      restart();
      return;
    }
    if (screen === SCREEN_PAUSED && (key === ' ' || key === 'p' || key === 'P')) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const state = world.state;
    if (key === ' ' || key === 'p' || key === 'P') {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (key === 'f' || key === 'F') {
      applyButton('speed');
    } else if (key === 'm' || key === 'M') {
      applyButton('sound');
    } else if (key === 'Escape') {
      ui.selected = -1;
      ui.panel = 'build';
    } else if (key === 'ArrowLeft') ui.cursor = Math.max(0, ui.cursor - 1);
    else if (key === 'ArrowRight') ui.cursor = Math.min(PLOT.slots - 1, ui.cursor + 1);
    else if (key === 'ArrowUp') ui.cursor = Math.max(0, ui.cursor - PLOT.cols);
    else if (key === 'ArrowDown') ui.cursor = Math.min(PLOT.slots - 1, ui.cursor + PLOT.cols);
    else if (key === 'Enter') selectSlot(ui.cursor);
    else if ((key >= '1' && key <= '9') || key === '0') {
      const type = BUILDING_IDS[key === '0' ? 9 : Number(key) - 1];
      const target = ui.selected >= 0 ? ui.selected : ui.cursor;
      if (!state.slots[target] && build(state, target, type)) {
        selectSlot(target);
        say(`Built ${BUILDINGS[type].name} −$${BUILDINGS[type].cost}`);
        audio.buildThock();
      } else if (state.slots[target]) selectSlot(target);
      else say('Not enough money.');
    } else if (key === '+' || key === '=') adjustPrice(state, ui.selected, 1);
    else if (key === '-' || key === '_') adjustPrice(state, ui.selected, -1);
    else if (key === 'e' || key === 'E') {
      cycleEdict(state);
      const edict = edictOf(state);
      say(edict.id ? `Edict: ${edict.name} — ${edict.blurb}` : 'Edict: none tonight.');
    } else if (key === 'c' || key === 'C') {
      cycleContract(state);
      const contract = contractOf(state);
      say(contract.id ? `Contract: ${contract.name} — ${contract.blurb}` : 'Contract: none this season.');
    } else if (key === 'l' || key === 'L') {
      const loanResult = toggleLoan(state);
      say(loanResult === 'borrowed' ? 'Bank loan: $400 borrowed — $6 interest every night.'
        : loanResult === 'repaid' ? 'Bank loan repaid in full.'
          : 'Not enough cash to repay the loan yet.');
    } else if (key === 'r' || key === 'R') applyButton('restock');
    else if (key === 'u' || key === 'U') applyButton('upgrade');
    else if (key === 'h' || key === 'H') applyButton('hire');
    else if (key === 'Tab') {
      ui.panel = ui.panel === 'staff' ? 'ledger' : ui.panel === 'ledger' ? 'build' : 'staff';
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    for (const event of input.takeEvents()) {
      if (event.type === 'click') handleClick(event.x, event.y);
      else handleKey(event.key);
    }
    if (messageT > 0) {
      messageT -= elapsed;
      if (messageT <= 0) ui.message = '';
    }
    if (screen === SCREEN_PLAY) {
      accumulator += elapsed * ui.speed;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        const flags = stepWorld(world, STEP);
        accumulator -= STEP;
        if (flags & EVENT_DAY_END) {
          screen = SCREEN_PROFIT;
          announce('Day settled. Profit ledger open.');
          audio.dayEndJingle();
        }
      }
      const st = world.state;
      if (st.day !== heardDay) {
        heardDay = st.day;
        heardServed = st.today.served;
        heardRivalLost = st.today.rivalLost ?? 0;
      }
      if (st.today.served > heardServed) {
        heardServed = st.today.served;
        audio.coinChime();
      }
      if ((st.today.rivalLost ?? 0) > heardRivalLost) {
        heardRivalLost = st.today.rivalLost;
        audio.rivalBlip();
      }
      if (st.critic.stars === 0) heardCriticStars = 0;
      else if (st.critic.stars !== heardCriticStars) {
        heardCriticStars = st.critic.stars;
        audio.criticSting();
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, ui);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Senja Market Tycoon. Click or press Space to open the market.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
