// Everything the player sees, drawn on one canvas: the twilight lane under
// tonight's season-tinted sky and weather (rain streaks, a heat glow,
// wind-blown leaves), the plot of buildable slots with ten distinct
// building silhouettes, each stall's takings today (bills plus guest tips)
// and gold links joining neighbour synergy pairs, the four guest kinds
// queueing and paying at their own sizes in kind colours (happy guests tip
// on the coin floater and a gold coin flies to the money counter; some
// defect to the rival cart at the gate strip when it undercuts),
// the one HUD strip (money, day, clock, reputation, stock, sound mute), the
// side panel (build menu, building controls with per-stall P&L, the
// fair-price guide, synergy pairs and the rival's price, staff list,
// ledger with tomorrow's forecast, tonight's edict and the season contract),
// the banner (tonight's season, weather and event, trend, critic, rival and
// tomorrow's forecast), and the title, profit (guest tips, the day's star
// rating, best stall, avoidable loss, tonight's crowd, synergy pairs, the
// rival's take, the campaign medals, tonight's edict, the season contract,
// the season) and game-over screens.
// The panel's buttons are computed here and shared with input, so what is
// drawn is exactly what can be clicked.
import {
  BUILDINGS, BUILDING_IDS, EVENTS, GOAL_DAY, GOAL_NET_WORTH, GUEST_KINDS, GUEST_KIND_IDS,
  MAX_STAFF, RIVAL_NAME, SEASONS, STAFF_ROLES, SYNERGY_WILLINGNESS, VIEW,
  WEATHERS, seasonForDay,
} from './config.js';
import {
  activeSynergies, bestStall, contractOf, contractSummary, crowdMix, dayStars,
  edictOf, edictSummary, loanSummary, medalSummary, netWorth, outlookForecast, priceGuide,
  seasonOf, staffRolesSummary, synergyPairsAt, tomorrowForecast,
} from './economy.js';
import { BANNER, HUD, PANEL, PLOT_AREA, RIVAL_PITCH, slotCentre, slotRect } from './layout.js';
import { capacityOf, clockLabel, totalStock, upgradeCost } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PROFIT = 'profit';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const INK = '#f5efe0';
const DIM = '#c9c2e8';
const PANEL_BG = 'rgba(24, 18, 46, 0.92)';
const GOLD = '#f2c14e';
const GOOD = '#7fb069';
const BAD = '#e4572e';

/** Create the renderer bound to a canvas. */
export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');

  function text(str, x, y, size, colour, align = 'left', weight = 'normal') {
    ctx.fillStyle = colour;
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function roundRect(x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawBackground(state) {
    // The sky tint follows the season: violet Lantern weeks, grey-blue
    // Monsoon, warm plum Festival — the campaign arc at a glance.
    const season = SEASONS[seasonForDay(state.day)];
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, season.skyTop);
    sky.addColorStop(0.55, season.skyMid);
    sky.addColorStop(1, season.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // String lights across the lane.
    ctx.strokeStyle = 'rgba(245, 239, 224, 0.25)';
    ctx.lineWidth = 1.5;
    for (let row = 0; row < 2; row += 1) {
      const y0 = 84 + row * 190;
      ctx.beginPath();
      ctx.moveTo(PLOT_AREA.x - 10, y0);
      ctx.quadraticCurveTo(PLOT_AREA.x + PLOT_AREA.w / 2, y0 + 34, PLOT_AREA.x + PLOT_AREA.w + 10, y0);
      ctx.stroke();
      for (let i = 0; i <= 14; i += 1) {
        const t = i / 14;
        const x = PLOT_AREA.x - 10 + t * (PLOT_AREA.w + 20);
        const y = y0 + 34 * 2 * t * (1 - t);
        ctx.fillStyle = i % 2 ? '#ffd97a' : '#ffb26b';
        ctx.beginPath();
        ctx.arc(x, y + 5, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Lane floor.
    ctx.fillStyle = '#3a3168';
    ctx.fillRect(PLOT_AREA.x - 12, PLOT_AREA.y - 12, PLOT_AREA.w + 24, PLOT_AREA.h + 44);
    ctx.fillStyle = '#443a78';
    ctx.fillRect(PLOT_AREA.x - 12, PLOT_AREA.y + PLOT_AREA.h + 4, PLOT_AREA.w + 24, 28);
    text('— market gate —', PLOT_AREA.x + PLOT_AREA.w / 2, PLOT_AREA.y + PLOT_AREA.h + 24, 13, DIM, 'center');
  }

  function drawHud(state, ui) {
    ctx.fillStyle = 'rgba(16, 12, 34, 0.95)';
    ctx.fillRect(HUD.x, HUD.y, HUD.w, HUD.h);
    text(`$ ${state.money.toLocaleString('en-US')}`, 20, 37, 24, state.money < 0 ? BAD : GOLD, 'left', 'bold');
    text(`Day ${state.day} / ${GOAL_DAY}`, 210, 37, 20, INK, 'left', 'bold');
    text(clockLabel(state), 330, 37, 20, INK, 'left', 'bold');
    const stars = Math.round(state.reputation * 5);
    text(`Rep ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`, 420, 37, 18, GOLD);
    text(`Stock ${totalStock(state)}`, 570, 37, 18, INK);
    text(`Worth $${netWorth(state).toLocaleString('en-US')} / $${GOAL_NET_WORTH.toLocaleString('en-US')}`, 680, 37, 18, DIM);
    for (const b of hudButtons(ui)) {
      roundRect(b.x, b.y, b.w, b.h, 8, b.active ? '#574b90' : '#2e2760', DIM);
      text(b.label, b.x + b.w / 2, b.y + 24, 15, INK, 'center', 'bold');
    }
  }

  function drawSlotBase(index, ui) {
    const r = slotRect(index);
    roundRect(r.x, r.y, r.w, r.h, 10, 'rgba(90, 76, 150, 0.35)', 'rgba(201, 194, 232, 0.4)');
    if (ui.selected === index) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4, 12);
      ctx.stroke();
    }
    if (ui.cursor === index && ui.selected !== index) {
      ctx.strokeStyle = 'rgba(245, 239, 224, 0.7)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.roundRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4, 12);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawEmptySlot(index) {
    const r = slotRect(index);
    text('+', r.x + r.w / 2, r.y + r.h / 2 + 4, 34, 'rgba(245, 239, 224, 0.55)', 'center', 'bold');
    text('build here', r.x + r.w / 2, r.y + r.h / 2 + 28, 13, 'rgba(245, 239, 224, 0.55)', 'center');
  }

  function drawBuildingArt(type, r) {
    const cx = r.x + r.w / 2;
    const top = r.y + 14;
    const ground = r.y + r.h - 34;
    if (type === 'snack') {
      // Striped awning stall.
      ctx.fillStyle = '#8a5a2b';
      ctx.fillRect(r.x + 18, top + 34, 6, ground - top - 34);
      ctx.fillRect(r.x + r.w - 24, top + 34, 6, ground - top - 34);
      for (let i = 0; i < 6; i += 1) {
        ctx.fillStyle = i % 2 ? '#f5efe0' : '#e4572e';
        ctx.beginPath();
        ctx.moveTo(r.x + 8 + i * 22.6, top + 36);
        ctx.lineTo(r.x + 8 + (i + 1) * 22.6, top + 36);
        ctx.lineTo(r.x + 8 + (i + 0.5) * 22.6, top + 12);
        ctx.fill();
      }
      ctx.fillStyle = '#6d4420';
      ctx.fillRect(r.x + 14, ground - 22, r.w - 28, 22);
      ctx.fillStyle = '#f2c14e';
      ctx.fillRect(r.x + 26, ground - 30, 30, 8);
      ctx.fillRect(r.x + 66, ground - 30, 30, 8);
      ctx.fillRect(r.x + 106, ground - 30, 22, 8);
    } else if (type === 'noodle') {
      // Hut with chimney and a steaming pot.
      ctx.fillStyle = '#7a4a21';
      ctx.fillRect(r.x + 22, top + 36, r.w - 44, ground - top - 36);
      ctx.fillStyle = '#4a2c14';
      ctx.beginPath();
      ctx.moveTo(r.x + 12, top + 38);
      ctx.lineTo(cx, top + 6);
      ctx.lineTo(r.x + r.w - 12, top + 38);
      ctx.fill();
      ctx.fillStyle = '#5b5b66';
      ctx.fillRect(r.x + r.w - 44, top + 2, 12, 26);
      ctx.fillStyle = 'rgba(245,239,224,0.8)';
      ctx.beginPath();
      ctx.arc(r.x + r.w - 38, top - 4, 6, 0, Math.PI * 2);
      ctx.arc(r.x + r.w - 34, top - 13, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2e2e38';
      ctx.beginPath();
      ctx.ellipse(cx, ground - 16, 26, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2a541';
      ctx.beginPath();
      ctx.ellipse(cx, ground - 18, 22, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'drink') {
      // Cart with a big umbrella and bottles.
      ctx.fillStyle = '#2e86ab';
      ctx.fillRect(r.x + 26, ground - 44, r.w - 52, 30);
      ctx.fillStyle = '#1d5a75';
      ctx.beginPath();
      ctx.arc(r.x + 44, ground - 8, 10, 0, Math.PI * 2);
      ctx.arc(r.x + r.w - 44, ground - 8, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, ground - 44);
      ctx.lineTo(cx, top + 22);
      ctx.stroke();
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath();
      ctx.moveTo(cx - 58, top + 30);
      ctx.quadraticCurveTo(cx, top - 4, cx + 58, top + 30);
      ctx.fill();
      const bottleColours = ['#e4572e', '#7fb069', '#bc4b8c', '#f2c14e'];
      for (let i = 0; i < 4; i += 1) {
        ctx.fillStyle = bottleColours[i];
        ctx.fillRect(r.x + 38 + i * 20, ground - 58, 9, 14);
      }
    } else if (type === 'dessert') {
      // Pink stand with a cake dome and bunting.
      ctx.fillStyle = '#bc4b8c';
      ctx.fillRect(r.x + 20, ground - 40, r.w - 40, 40);
      ctx.fillStyle = '#f5efe0';
      ctx.beginPath();
      ctx.arc(cx, ground - 40, 26, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#f7c8d8';
      ctx.fillRect(cx - 18, ground - 52, 36, 12);
      ctx.fillStyle = '#e4572e';
      ctx.beginPath();
      ctx.arc(cx, ground - 56, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f5efe0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r.x + 14, top + 6);
      ctx.quadraticCurveTo(cx, top + 26, r.x + r.w - 14, top + 6);
      ctx.stroke();
      const flagColours = ['#e4572e', '#f2c14e', '#7fb069', '#2e86ab', '#bc4b8c'];
      for (let i = 0; i < 5; i += 1) {
        ctx.fillStyle = flagColours[i];
        const fx = r.x + 22 + i * 26;
        ctx.beginPath();
        ctx.moveTo(fx, top + 10 + Math.sin(i) * 2);
        ctx.lineTo(fx + 12, top + 10);
        ctx.lineTo(fx + 6, top + 22);
        ctx.fill();
      }
    } else if (type === 'grill') {
      // Charcoal pit with skewers and rising smoke.
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(r.x + 22, ground - 30, r.w - 44, 30);
      ctx.fillStyle = '#e4572e';
      ctx.fillRect(r.x + 30, ground - 34, r.w - 60, 7);
      ctx.fillStyle = '#f2c14e';
      ctx.fillRect(r.x + 38, ground - 34, 18, 7);
      ctx.fillRect(r.x + 78, ground - 34, 18, 7);
      ctx.strokeStyle = '#f5efe0';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i += 1) {
        const sx = r.x + 38 + i * 24;
        ctx.beginPath();
        ctx.moveTo(sx, ground - 34);
        ctx.lineTo(sx + 8, ground - 52);
        ctx.stroke();
        ctx.fillStyle = '#b5651d';
        ctx.fillRect(sx + 1, ground - 50, 8, 7);
        ctx.fillRect(sx + 3, ground - 43, 8, 7);
      }
      ctx.fillStyle = 'rgba(245,239,224,0.55)';
      ctx.beginPath();
      ctx.arc(cx - 16, top + 22, 7, 0, Math.PI * 2);
      ctx.arc(cx + 2, top + 12, 9, 0, Math.PI * 2);
      ctx.arc(cx + 20, top + 24, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5d3d1c';
      ctx.fillRect(r.x + 18, top + 30, 5, ground - top - 30);
      ctx.fillRect(r.x + r.w - 23, top + 30, 5, ground - top - 30);
      ctx.fillStyle = '#7a4a21';
      ctx.beginPath();
      ctx.moveTo(r.x + 10, top + 32);
      ctx.lineTo(cx, top + 14);
      ctx.lineTo(r.x + r.w - 10, top + 32);
      ctx.fill();
    } else if (type === 'coffee') {
      // Cart with a big steaming cup on top.
      ctx.fillStyle = '#5d3d1c';
      ctx.fillRect(r.x + 28, ground - 36, r.w - 56, 26);
      ctx.fillStyle = '#2e2e38';
      ctx.beginPath();
      ctx.arc(r.x + 46, ground - 6, 9, 0, Math.PI * 2);
      ctx.arc(r.x + r.w - 46, ground - 6, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5efe0';
      ctx.beginPath();
      ctx.moveTo(cx - 26, ground - 62);
      ctx.lineTo(cx + 26, ground - 62);
      ctx.lineTo(cx + 20, ground - 36);
      ctx.lineTo(cx - 20, ground - 36);
      ctx.fill();
      ctx.fillStyle = '#6f4e37';
      ctx.fillRect(cx - 24, ground - 62, 48, 6);
      ctx.strokeStyle = '#f5efe0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx + 32, ground - 50, 9, -1.2, 1.2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(245,239,224,0.75)';
      ctx.lineWidth = 2.5;
      for (const dx of [-12, 0, 12]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx, ground - 68);
        ctx.quadraticCurveTo(cx + dx - 5, ground - 78, cx + dx, ground - 88);
        ctx.stroke();
      }
      ctx.fillStyle = '#f2c14e';
      ctx.fillRect(r.x + 34, ground - 48, 10, 12);
      ctx.fillRect(r.x + r.w - 44, ground - 48, 10, 12);
    } else if (type === 'fruit') {
      // Stall with crates of bright fruit under a green canopy.
      ctx.fillStyle = '#8a5a2b';
      ctx.fillRect(r.x + 18, top + 34, 6, ground - top - 34);
      ctx.fillRect(r.x + r.w - 24, top + 34, 6, ground - top - 34);
      for (let i = 0; i < 6; i += 1) {
        ctx.fillStyle = i % 2 ? '#f5efe0' : '#7fb069';
        ctx.beginPath();
        ctx.moveTo(r.x + 8 + i * 22.6, top + 36);
        ctx.lineTo(r.x + 8 + (i + 1) * 22.6, top + 36);
        ctx.lineTo(r.x + 8 + (i + 0.5) * 22.6, top + 12);
        ctx.fill();
      }
      ctx.fillStyle = '#6d4420';
      ctx.fillRect(r.x + 14, ground - 20, r.w - 28, 20);
      const fruitColours = ['#e4572e', '#f2c14e', '#bc4b8c', '#7fb069', '#f28c28', '#e4572e'];
      for (let i = 0; i < 6; i += 1) {
        ctx.fillStyle = fruitColours[i];
        ctx.beginPath();
        ctx.arc(r.x + 30 + i * 18, ground - 26, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 5; i += 1) {
        ctx.fillStyle = fruitColours[(i + 2) % fruitColours.length];
        ctx.beginPath();
        ctx.arc(r.x + 39 + i * 18, ground - 38, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (type === 'seating') {
      // Two tables with umbrellas.
      for (const dx of [-38, 38]) {
        ctx.fillStyle = '#7fb069';
        ctx.beginPath();
        ctx.moveTo(cx + dx - 30, top + 34);
        ctx.quadraticCurveTo(cx + dx, top + 8, cx + dx + 30, top + 34);
        ctx.fill();
        ctx.fillStyle = '#f5efe0';
        ctx.beginPath();
        ctx.ellipse(cx + dx, ground - 26, 24, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8a5a2b';
        ctx.fillRect(cx + dx - 3, ground - 26, 6, 24);
        ctx.fillRect(cx + dx - 34, ground - 18, 12, 12);
        ctx.fillRect(cx + dx + 22, ground - 18, 12, 12);
      }
    } else if (type === 'lantern') {
      // Poles with a string of glowing lanterns.
      ctx.fillStyle = '#4a2c14';
      ctx.fillRect(r.x + 16, top + 10, 6, ground - top - 10);
      ctx.fillRect(r.x + r.w - 22, top + 10, 6, ground - top - 10);
      ctx.strokeStyle = '#f5efe0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r.x + 19, top + 12);
      ctx.quadraticCurveTo(cx, top + 40, r.x + r.w - 19, top + 12);
      ctx.stroke();
      const lanternColours = ['#ffb26b', '#ffd97a', '#ff8c69', '#ffd97a', '#ffb26b'];
      for (let i = 0; i < 5; i += 1) {
        const t = (i + 0.5) / 5;
        const lx = r.x + 19 + t * (r.w - 38);
        const ly = top + 12 + 28 * 2 * t * (1 - t) + 8;
        const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 20);
        glow.addColorStop(0, 'rgba(255, 217, 122, 0.55)');
        glow.addColorStop(1, 'rgba(255, 217, 122, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = lanternColours[i];
        ctx.beginPath();
        ctx.ellipse(lx, ly, 8, 11, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#8a5a2b';
      ctx.fillRect(cx - 34, ground - 14, 68, 8);
    } else if (type === 'shed') {
      // Store shed with stacked crates.
      ctx.fillStyle = '#6b6f7a';
      ctx.fillRect(r.x + 24, top + 30, r.w - 48, ground - top - 30);
      ctx.fillStyle = '#454a55';
      ctx.beginPath();
      ctx.moveTo(r.x + 16, top + 32);
      ctx.lineTo(r.x + r.w - 16, top + 32);
      ctx.lineTo(r.x + r.w - 30, top + 14);
      ctx.lineTo(r.x + 30, top + 14);
      ctx.fill();
      ctx.fillStyle = '#8a5a2b';
      ctx.fillRect(r.x + 34, ground - 26, 26, 26);
      ctx.fillRect(r.x + 64, ground - 26, 26, 26);
      ctx.fillRect(r.x + 49, ground - 50, 26, 24);
      ctx.strokeStyle = '#5d3d1c';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x + 34, ground - 26, 26, 26);
      ctx.strokeRect(r.x + 64, ground - 26, 26, 26);
      ctx.strokeRect(r.x + 49, ground - 50, 26, 24);
    }
  }

  function drawBuilding(state, index) {
    const b = state.slots[index];
    const r = slotRect(index);
    drawBuildingArt(b.type, r);
    // Staff member behind the counter, cap coloured by role (Cook gold,
    // Host green, Hawker pink) with the role named under the figure.
    if (b.staffed) {
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h - 52;
      const roleColours = { cook: '#f2c14e', host: '#7fb069', hawker: '#bc4b8c' };
      const roleColour = roleColours[b.staffRole] ?? '#f2c14e';
      ctx.fillStyle = '#2e86ab';
      ctx.fillRect(cx - 9, cy, 18, 16);
      ctx.fillStyle = '#f2c9a0';
      ctx.beginPath();
      ctx.arc(cx, cy - 6, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = roleColour;
      ctx.fillRect(cx - 9, cy - 14, 18, 5);
      text(STAFF_ROLES[b.staffRole]?.name ?? 'Staff', cx, cy + 27, 11, roleColour, 'center', 'bold');
    }
    // Name, level pips, price tag.
    text(BUILDINGS[b.type].name, r.x + r.w / 2, r.y + r.h - 20, 14, INK, 'center', 'bold');
    for (let i = 0; i < b.level; i += 1) {
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.arc(r.x + r.w - 12 - i * 13, r.y + 13, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (BUILDINGS[b.type].kind === 'sell') {
      roundRect(r.x + 6, r.y + 6, 44, 20, 6, 'rgba(16,12,34,0.85)', null);
      text(`$${b.price}`, r.x + 28, r.y + 21, 14, GOLD, 'center', 'bold');
      // Today's takings on the stall itself — bills plus guest tips, the P&L
      // audit at a glance.
      const takings = b.todayRevenue + (b.todayTips ?? 0);
      if (takings > 0) {
        roundRect(r.x + r.w / 2 - 32, r.y + 6, 64, 20, 6, 'rgba(16,12,34,0.85)', null);
        text(`+$${Math.round(takings)}`, r.x + r.w / 2, r.y + 21, 13, GOOD, 'center', 'bold');
      }
      // Stock bar.
      const cap = capacityOf(state, b);
      ctx.fillStyle = 'rgba(16,12,34,0.8)';
      ctx.fillRect(r.x + 10, r.y + r.h - 12, r.w - 20, 7);
      ctx.fillStyle = b.stock <= 2 ? BAD : GOOD;
      ctx.fillRect(r.x + 10, r.y + r.h - 12, (r.w - 20) * Math.min(1, b.stock / cap), 7);
      text(`${b.stock}`, r.x + r.w - 8, r.y + r.h - 14, 11, DIM, 'right');
    }
  }

  /**
   * Neighbour synergy pairs as gold links between paired stalls, with a "+10%"
   * pill at the midpoint — placement you can read at a glance, even shrunk.
   * Drawn over the stalls, under the guests.
   */
  function drawSynergies(state) {
    for (const pair of activeSynergies(state)) {
      const a = slotCentre(pair.a);
      const b = slotCentre(pair.b);
      ctx.strokeStyle = 'rgba(242, 193, 78, 0.35)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      for (const p of [a, b]) {
        ctx.fillStyle = GOLD;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      roundRect(mx - 27, my - 10, 54, 20, 9, 'rgba(16,12,34,0.9)', GOLD);
      text('+10%', mx, my + 5, 13, GOLD, 'center', 'bold');
    }
  }

  /**
   * The rival cart's badge at the banner's right end: tonight's dish and
   * price, and how many guests it has taken today — the undercut you answer
   * with prices, read at a glance beside tonight's weather and event.
   * Defectors walk to the cart's pitch at the gate strip's right end.
   */
  function drawRival(state) {
    const rival = state.rival;
    if (!rival) return;
    const dish = BUILDINGS[rival.type].name.split(' ')[0];
    // The cart itself, parked at its pitch on the gate strip: a red canopy,
    // body and wheels, so a defector walks to a cart you can see, not a badge.
    const px = RIVAL_PITCH.x;
    ctx.fillStyle = BAD;
    ctx.beginPath();
    ctx.moveTo(px + 6, 630);
    ctx.lineTo(px + 94, 612);
    ctx.lineTo(px + 182, 630);
    ctx.closePath();
    ctx.fill();
    roundRect(px + 14, 630, 160, 20, 5, 'rgba(58, 20, 20, 0.95)', BAD);
    text(`${dish} $${rival.price}`, px + 94, 645, 13, '#ffb3a0', 'center', 'bold');
    ctx.fillStyle = '#241d4d';
    for (const wx of [px + 36, px + 152]) {
      ctx.beginPath();
      ctx.arc(wx, 653, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    const w = 188;
    const x = BANNER.x + BANNER.w - w - 8;
    const y = BANNER.y + 7;
    roundRect(x, y, w, 34, 8, 'rgba(58, 20, 20, 0.95)', BAD);
    text(`${RIVAL_NAME}: ${dish} $${rival.price}`, x + w / 2, y + 15, 14, '#ffb3a0', 'center', 'bold');
    const taken = state.today.rivalLost ?? 0;
    text(taken > 0 ? `took ${taken} guests today` : 'nobody defected yet', x + w / 2, y + 29, 11, '#ffb3a0', 'center');
  }

  function drawCustomers(state) {
    const sorted = [...state.customers].sort((a, b) => a.y - b.y);
    for (const g of sorted) {
      const bobY = Math.sin(g.bob) * 1.6;
      // Each kind walks at its own size: families largest (with a child in
      // tow), students smallest; the critic towers over all of them. The
      // kind colour fills hat and shirt so the crowd reads at a glance.
      const r = g.critic ? 17 : (GUEST_KINDS[g.kind]?.size ?? 12);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(g.x, g.y + r + 1, r, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = g.vip ? '#f2c14e' : '#e8e3d5';
      ctx.beginPath();
      ctx.arc(g.x, g.y + bobY, r, 0, Math.PI * 2);
      ctx.fill();
      if (!g.vip) {
        ctx.fillStyle = g.colour;
        ctx.beginPath();
        ctx.arc(g.x, g.y + bobY + 2, r - 1, 0, Math.PI);
        ctx.fill();
      }
      ctx.fillStyle = g.colour;
      ctx.beginPath();
      ctx.arc(g.x, g.y + bobY - 3, r, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(g.x - r - 2, g.y + bobY - 4, (r + 2) * 2, 3);
      ctx.strokeStyle = 'rgba(16,12,34,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(g.x, g.y + bobY, r, 0, Math.PI * 2);
      ctx.stroke();
      if (g.kind === 'family' && !g.critic) {
        ctx.fillStyle = '#e8e3d5';
        ctx.beginPath();
        ctx.arc(g.x + r + 6, g.y + bobY + 5, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = g.colour;
        ctx.beginPath();
        ctx.arc(g.x + r + 6, g.y + bobY + 3, 7, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(g.x + r + 6, g.y + bobY + 6, 6, 0, Math.PI);
        ctx.fill();
      }
      if (g.critic) {
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(g.x, g.y + bobY, r + 3, 0, Math.PI * 2);
        ctx.stroke();
        text('★ CRITIC', g.x, g.y - r - 10, 14, GOLD, 'center', 'bold');
      }
      if (g.mode === 'queue' && g.waited > g.patience * 0.7) {
        text('!', g.x, g.y - r - 8, 15, BAD, 'center', 'bold');
      }
    }
    for (const f of state.floaters) {
      const rise = f.t * 26;
      ctx.globalAlpha = Math.max(0, 1 - f.t / 1.1);
      text(f.text, f.x, f.y - rise, f.vip ? 21 : 18, GOLD, 'center', 'bold');
      ctx.globalAlpha = 1;
      // A paid coin flies from the counter to the money counter (top-left),
      // so a sale reads as money arriving, not just text over a stall.
      if (f.text.startsWith('+')) {
        const p = Math.min(1, f.t / 1.1);
        const cx = f.x + (34 - f.x) * p;
        const cy = (f.y - 12) + (27 - (f.y - 12)) * p - Math.sin(p * Math.PI) * 18;
        ctx.fillStyle = GOLD;
        ctx.beginPath();
        ctx.arc(cx, cy, f.vip ? 10 : 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(16,12,34,0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
        text('$', cx, cy + 4, 11, '#241d4d', 'center', 'bold');
      }
    }
  }

  /**
   * Tonight's weather drawn over the lane: rain streaks slanting down, a warm
   * glow on a heatwave night, leaves drifting on high wind. Positions derive
   * from the day clock alone, so a staged frame always renders the same sky.
   */
  function drawWeather(state) {
    const weather = state.weather ?? 'clear';
    if (weather === 'clear') return;
    const t = state.clock;
    if (weather === 'rain') {
      ctx.strokeStyle = 'rgba(174, 194, 255, 0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const fall = (t * 340) % 720;
      for (let i = 0; i < 120; i += 1) {
        const x = (i * 131) % VIEW.width;
        const y = ((i * 89) + fall) % VIEW.height;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4, y + 15);
      }
      ctx.stroke();
    } else if (weather === 'heat') {
      const glow = ctx.createRadialGradient(
        VIEW.width / 2, -80, 60, VIEW.width / 2, -80, 560,
      );
      glow.addColorStop(0, 'rgba(255, 150, 60, 0.34)');
      glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = 'rgba(255, 180, 90, 0.85)';
      ctx.beginPath();
      ctx.arc(VIEW.width / 2, 6, 34, 0, Math.PI * 2);
      ctx.fill();
    } else if (weather === 'wind') {
      ctx.fillStyle = 'rgba(245, 239, 224, 0.75)';
      for (let i = 0; i < 26; i += 1) {
        const x = ((i * 197) + t * 150) % (VIEW.width + 40) - 20;
        const y = 90 + ((i * 61) % 520) + Math.sin(t * 2 + i) * 10;
        ctx.beginPath();
        ctx.ellipse(x, y, 6, 3, 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawBanner(state, ui) {
    roundRect(BANNER.x, BANNER.y, BANNER.w, BANNER.h, 10, PANEL_BG, null);
    const ev = EVENTS[state.event];
    const wx = WEATHERS[state.weather ?? 'clear'];
    const season = seasonOf(state);
    const edict = edictOf(state);
    const contract = contractOf(state);
    // With the rival badge at the banner's right end, the event blurb gives
    // way and the edict shortens, so the edict and contract names never clip.
    const tight = Boolean(state.rival && (edict.id || contract.id));
    const edictNote = edict.id ? ` · Edict: ${tight ? edict.short : edict.name}` : '';
    const contractNote = contract.id ? ` · Contract: ${contract.short}` : '';
    const blurb = (state.rival && edict.id) || contract.id ? '' : ` — ${ev.blurb}`;
    text(`${season.name} · ${wx.name} · ${ev.name}${blurb}${edictNote}${contractNote}`, BANNER.x + 16, BANNER.y + 21, 15, INK, 'left', 'bold');
    const fc = tomorrowForecast(state);
    const turn = fc.seasonTurnsTomorrow ? ` · ${fc.tomorrowSeasonName} tomorrow!` : '';
    const evShort = fc.event === 'none' ? 'calm' : fc.eventName;
    const tomorrow = `Tomorrow: ${fc.band} ${fc.weatherName} ${evShort}${fc.rival ? ` · Rival ${fc.rivalTypeName.split(' ')[0]} $${fc.rivalPrice}` : ''}${fc.criticTomorrow ? ' · Critic night' : ''}${turn}`;
    let second = `Trend today: ${BUILDINGS[state.trend].name} (guests pay more) · ${tomorrow}`;
    if (state.critic?.tonight) {
      second = state.critic.stars > 0
        ? `Critic rated ${state.critic.stallName} ${'★'.repeat(state.critic.stars)}${'☆'.repeat(5 - state.critic.stars)} · ${tomorrow}`
        : `Trend: ${BUILDINGS[state.trend].name} pays more · Critic tonight 21:20 · ${tomorrow}`;
    }
    text(second, BANNER.x + 16, BANNER.y + 40, 13, state.critic?.tonight || fc.criticTomorrow || fc.seasonTurnsTomorrow ? GOLD : DIM);
    if (ui.message) text(ui.message, BANNER.x + BANNER.w - 16, BANNER.y + 21, 14, GOLD, 'right', 'bold');
  }

  function drawPanel(state, ui) {
    roundRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 12, PANEL_BG, 'rgba(201,194,232,0.35)');
    for (const b of panelButtons(state, ui)) {
      if (b.kind === 'tab') {
        roundRect(b.x, b.y, b.w, b.h, 8, b.active ? '#574b90' : '#2e2760', b.active ? GOLD : DIM);
        text(b.label, b.x + b.w / 2, b.y + 22, 15, INK, 'center', 'bold');
      } else if (b.kind === 'card') {
        roundRect(b.x, b.y, b.w, b.h, 10, b.disabled ? 'rgba(46,39,96,0.5)' : '#3a3168', b.disabled ? 'rgba(201,194,232,0.3)' : DIM);
        text(b.label, b.x + 14, b.y + 19, 15, b.disabled ? DIM : INK, 'left', 'bold');
        text(b.sub, b.x + 14, b.y + 36, 11.5, DIM);
        text(b.price, b.x + b.w - 14, b.y + 19, 15, b.disabled ? DIM : GOLD, 'right', 'bold');
      } else if (b.kind === 'row') {
        roundRect(b.x, b.y, b.w, b.h, 8, '#3a3168', DIM);
        text(b.label, b.x + 12, b.y + 21, 14, INK);
        text(b.price ?? '', b.x + b.w - 12, b.y + 21, 14, GOLD, 'right', 'bold');
      } else {
        roundRect(b.x, b.y, b.w, b.h, 8, b.disabled ? 'rgba(46,39,96,0.5)' : '#574b90', DIM);
        text(b.label, b.x + b.w / 2, b.y + 23, 15, b.disabled ? DIM : INK, 'center', 'bold');
      }
    }
    if (ui.panel === 'building' && ui.selected >= 0 && state.slots[ui.selected]) {
      drawBuildingDetails(state, ui);
    } else if (ui.panel === 'staff') {
      drawStaffDetails(state, ui);
    } else if (ui.panel === 'ledger') {
      drawLedgerDetails(state);
    } else if (ui.selected < 0) {
      text('Click a plot slot to build.', PANEL.x + 16, PANEL.y + 120, 16, INK);
      text('Keys 1-9,0 build, arrows move,', PANEL.x + 16, PANEL.y + 144, 14, DIM);
      text('Space pauses, F speeds up.', PANEL.x + 16, PANEL.y + 164, 14, DIM);
    }
  }

  function drawBuildingDetails(state, ui) {
    const b = state.slots[ui.selected];
    const spec = BUILDINGS[b.type];
    let y = PANEL.y + 92;
    text(`${spec.name} — Lv ${b.level}`, PANEL.x + 16, y, 19, INK, 'left', 'bold');
    y += 20;
    text(spec.blurb, PANEL.x + 16, y, 13, DIM);
    y += 24;
    if (spec.kind === 'sell') {
      text(`Price $${b.price}   Stock ${b.stock}/${capacityOf(state, b)}`, PANEL.x + 16, y, 16, INK);
      y += 22;
      const guide = priceGuide(state, b, ui.selected);
      const fairLabel = `Fair price ~$${Math.round(guide.fair)} tonight`;
      if (guide.verdict === 'over') {
        text(`${fairLabel} — over, guests balk`, PANEL.x + 16, y, 14, BAD, 'left', 'bold');
      } else if (guide.verdict === 'under') {
        text(`${fairLabel} — room to raise`, PANEL.x + 16, y, 14, GOOD, 'left', 'bold');
      } else {
        text(`${fairLabel} — priced fair`, PANEL.x + 16, y, 14, GOLD, 'left', 'bold');
      }
      y += 22;
      const role = STAFF_ROLES[b.staffRole];
      text(`Queue ${b.queue.length}   ${role ? `${role.name} — ${role.blurb}` : 'Unstaffed'}`, PANEL.x + 16, y, 15, DIM);
      y += 22;
      text(`Today +$${Math.round(b.todayRevenue + (b.todayTips ?? 0))} · ${b.todayServed} served · $${Math.round(b.todayTips ?? 0)} tips`, PANEL.x + 16, y, 15, GOLD, 'left', 'bold');
      y += 22;
      text(`Auto-restock ${b.autoRestock ? 'ON' : 'OFF'}`, PANEL.x + 16, y, 15, DIM);
      y += 22;
      const pairs = synergyPairsAt(state, ui.selected);
      if (pairs.length > 0) {
        const names = [...new Set(pairs.map((p) => p.name))].join(' · ');
        const pct = Math.round((SYNERGY_WILLINGNESS ** pairs.length - 1) * 100);
        text(`Synergy: ${names} (+${pct}%)`, PANEL.x + 16, y, 14, GOLD, 'left', 'bold');
      } else {
        text('Synergy: none — pair a partner beside it', PANEL.x + 16, y, 14, DIM);
      }
      y += 22;
      if (state.rival && state.rival.type === b.type) {
        if (b.price <= state.rival.price) {
          text(`Rival sells this at $${state.rival.price} — you hold the lane`, PANEL.x + 16, y, 14, GOOD, 'left', 'bold');
        } else {
          text(`Rival sells this at $${state.rival.price} — match it to win guests back`, PANEL.x + 16, y, 14, BAD, 'left', 'bold');
        }
      } else if (state.rival) {
        text(`Rival tonight: ${BUILDINGS[state.rival.type].name} $${state.rival.price}`, PANEL.x + 16, y, 14, DIM);
      }
    } else {
      text('Support building — no sales,', PANEL.x + 16, y, 15, DIM);
      y += 22;
      text('it lifts the stalls around it.', PANEL.x + 16, y, 15, DIM);
    }
  }

  function drawStaffDetails(state, ui) {
    let y = PANEL.y + 92;
    const summary = staffRolesSummary(state);
    text(`Staff ${state.staff.length}/${MAX_STAFF} — wages $${summary.wageBill}/day`, PANEL.x + 16, y, 17, INK, 'left', 'bold');
    y += 24;
    text(`Cook x${summary.counts.cook} · Host x${summary.counts.host} · Hawker x${summary.counts.hawker}`, PANEL.x + 16, y, 14, GOLD, 'left', 'bold');
    y += 20;
    text('Cook fast · Host patient · Hawker pays more', PANEL.x + 16, y, 13, DIM);
    if (state.staff.length === 0) {
      text('No staff yet — hire below.', PANEL.x + 16, y + 34, 15, DIM);
    }
    const rowsEnd = PANEL.y + 152 + state.staff.length * 76;
    if (rowsEnd + 52 < PANEL.y + PANEL.h - 52) {
      text('Tonight\'s guests', PANEL.x + 16, rowsEnd + 14, 13, DIM, 'left', 'bold');
      drawKindLegend(PANEL.x + 16, rowsEnd + 30, 2, false);
    }
    void ui;
  }

  function drawLedgerDetails(state) {
    let y = PANEL.y + 86;
    text('Today so far', PANEL.x + 16, y, 18, INK, 'left', 'bold');
    y += 26;
    const rows = [
      ['Revenue', `$${Math.round(state.today.revenue)}`],
      ['Guest tips', `$${Math.round(state.today.tips ?? 0)}`],
      ['Restock', `-$${Math.round(state.today.restock)}`],
      ['Building', `-$${Math.round(state.today.build)}`],
      ['Served / lost', `${state.today.served} / ${state.today.lost}`],
      ['Cash', `$${state.money.toLocaleString('en-US')}`],
      ['Net worth', `$${netWorth(state).toLocaleString('en-US')}`],
      ['Medals', `${medalSummary(state).count}/${medalSummary(state).total}`],
      ['Edict tonight', edictOf(state).id ? edictOf(state).name : 'none (E to pick)'],
      ['Edict offers', edictSummary(state).offersLine],
      ['Contract', contractSummary(state).line],
      ['Bank loan', loanSummary(state).line],
    ];
    if (state.critic?.lastStars > 0) {
      rows.push(['Critic last review',
        `${'★'.repeat(state.critic.lastStars)}${'☆'.repeat(5 - state.critic.lastStars)}`]);
    } else if (state.critic?.tonight) {
      rows.push(['Critic', 'tonight 21:20']);
    }
    const top = bestStall(state);
    if (top) rows.push(['Top stall today', `${top.name} +$${top.revenue + top.tips}`]);
    rows.push(['Synergy pairs', `${activeSynergies(state).length} (+10% each)`]);
    if (state.rival) {
      rows.push([`Rival ${BUILDINGS[state.rival.type].name} $${state.rival.price}`,
        `lost ${state.today.rivalLost ?? 0} ($${Math.round(state.today.rivalLostValue ?? 0)})`]);
    }
    rows.push(['Crowd served', crowdMix(state.today.kinds, true)]);
    const roster = staffRolesSummary(state);
    if (roster.total > 0) {
      rows.push(['Staff', `${roster.total} (Cook ${roster.counts.cook} · Host ${roster.counts.host} · Hawker ${roster.counts.hawker})`]);
    }
    rows.push(['Weather tonight', WEATHERS[state.weather ?? 'clear'].name]);
    const fcSeason = tomorrowForecast(state);
    rows.push(['Season', `${fcSeason.seasonName} (${fcSeason.seasonDay}/10)`]);
    if (fcSeason.seasonTurnsTomorrow) rows.push(['Season turns', `${fcSeason.tomorrowSeasonName} tomorrow`]);
    const fc = tomorrowForecast(state);
    rows.push(['Tomorrow', `${fc.band} ${fc.weatherName} ${fc.eventName}`]);
    rows.push(['Trend tomorrow', fc.trendName]);
    const outlook = outlookForecast(state);
    if (outlook.length > 1) {
      rows.push([`Outlook D${outlook[0].day}–${outlook[outlook.length - 1].day}`, outlook.map((o) => o.band).join('·')]);
    }
    if (fc.rival) rows.push(['Rival tomorrow', `${fc.rivalTypeName} $${fc.rivalPrice}`]);
    if (fc.criticTomorrow) rows.push(['Critic tomorrow', '21:20']);
    for (const [k, v] of rows) {
      text(k, PANEL.x + 16, y, 15, DIM);
      text(v, PANEL.x + PANEL.w - 16, y, 15, INK, 'right', 'bold');
      y += 15;
    }
    y += 6;
    text('Past days', PANEL.x + 16, y, 16, INK, 'left', 'bold');
    y += 20;
    for (const l of state.ledger.slice(-5)) {
      const stars = l.stars ?? dayStars({
        net: l.net, served: l.served, lost: l.lost, avoidableTotal: l.avoidable?.total ?? 0,
      });
      text(`Day ${l.day} ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`, PANEL.x + 16, y, 14, DIM);
      text(`${l.net >= 0 ? '+' : ''}$${l.net}`, PANEL.x + PANEL.w - 16, y, 14, l.net >= 0 ? GOOD : BAD, 'right', 'bold');
      y += 18;
    }
    if (state.ledger.length === 0) text('No settled days yet.', PANEL.x + 16, y, 14, DIM);
  }

  // The four guest kinds named in their own colours (mini figures mirroring
  // drawCustomers), so tonight's crowd reads in the lane at a glance: who
  // buys two, who pays more, who waits the longest.
  const KIND_TRAITS = { regular: '', family: ' · buys 2', tourist: ' · pays more', student: ' · waits longest' };
  function drawKindLegend(cx, y, perRow, centred) {
    const items = GUEST_KIND_IDS.map((id) => ({ k: GUEST_KINDS[id], label: GUEST_KINDS[id].name + KIND_TRAITS[id] }));
    ctx.font = '12px system-ui, sans-serif';
    const wOf = (it) => 24 + ctx.measureText(it.label).width;
    for (let r = 0; r * perRow < items.length; r += 1) {
      const row = items.slice(r * perRow, (r + 1) * perRow);
      const rowW = row.reduce((sum, it) => sum + wOf(it), 0) + 16 * (row.length - 1);
      let x = centred ? cx - rowW / 2 : cx;
      for (const it of row) {
        const gy = y + r * 22;
        ctx.fillStyle = '#e8e3d5';
        ctx.beginPath(); ctx.arc(x + 8, gy, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = it.k.hat;
        ctx.beginPath(); ctx.arc(x + 8, gy + 1, 7, 0, Math.PI); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 8, gy - 2, 8, Math.PI, 0); ctx.fill();
        ctx.fillRect(x - 2, gy - 3, 20, 3);
        text(it.label, x + 24, gy + 4, 12, DIM);
        x += wOf(it) + 16;
      }
    }
  }

  function drawTitle(state) {
    // Dim the plot side only: the card sits over the lane while the side
    // panel stays crisp beside it, so the title screen shows the market's
    // own controls (building panel, price guide, upgrade) behind the name.
    ctx.fillStyle = 'rgba(16, 12, 34, 0.55)';
    ctx.fillRect(0, 0, PANEL.x, VIEW.height);
    const w = 760;
    const h = 330;
    const x = PLOT_AREA.x + (PLOT_AREA.w - w) / 2;
    const cx = x + w / 2;
    const y = 150;
    roundRect(x, y, w, h, 18, 'rgba(24, 18, 46, 0.95)', GOLD);
    text('SENJA MARKET TYCOON', cx, y + 78, 52, GOLD, 'center', 'bold');
    text('Build a twilight night market, stall by stall.', cx, y + 116, 20, INK, 'center');
    text('10 stalls · 4 upgrade tiers · 5 events · 4 weathers · 3 seasons · synergy · rival cart', cx, y + 158, 17, DIM, 'center');
    text('6 staff · 3 roles · 4 kinds · critic · 5-night forecast · P&L · tips & stars · medals · 6 edicts · 3 contracts · bank loan', cx, y + 182, 14, DIM, 'center');
    drawKindLegend(cx, y + 198, 4, true);
    text(`Goal: net worth $${GOAL_NET_WORTH.toLocaleString('en-US')} by Day ${GOAL_DAY} — go broke and the lane closes.`, cx, y + 230, 16, INK, 'center');
    text('Mouse: click slots and panels. Keys: 1-9,0 build · arrows · Space pause · F speed · M sound · E edict · C contract · L loan', cx, y + 256, 13, DIM, 'center');
    text('Click or press Space to open the market', cx, y + 296, 19, GOLD, 'center', 'bold');
    void state;
  }

  function drawProfit(state) {
    ctx.fillStyle = 'rgba(16, 12, 34, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const l = state.lastLedger;
    if (!l) return;
    const w = 600;
    const h = 702;
    const x = (VIEW.width - w) / 2;
    const y = 9;
    roundRect(x, y, w, h, 18, 'rgba(24, 18, 46, 0.97)', GOLD);
    text(`Day ${l.day} — Profit Ledger`, VIEW.width / 2, y + 52, 30, GOLD, 'center', 'bold');
    const rows = [
      ['Revenue', `+$${l.revenue.toLocaleString('en-US')}`],
      ['Guest tips', `+$${(l.tips ?? 0).toLocaleString('en-US')}`],
      ['Restock costs', `-$${l.restock.toLocaleString('en-US')}`],
      ['Building & upgrades', `-$${l.build.toLocaleString('en-US')}`],
      ['Staff wages', `-$${l.wages.toLocaleString('en-US')}`],
      ['Rent', `-$${l.rent.toLocaleString('en-US')}`],
      ['Stock spoiled overnight', `${l.spoiled} units`],
      ['Guests served / lost', `${l.served} / ${l.lost}`],
    ];
    if (l.critic) {
      rows.push([`Critic review — ${l.critic.stall}`,
        `${'★'.repeat(l.critic.stars)}${'☆'.repeat(5 - l.critic.stars)} ${l.critic.stars}/5`]);
    }
    let ry = y + 96;
    for (const [k, v] of rows) {
      text(k, x + 48, ry, 18, DIM);
      text(v, x + w - 48, ry, 18, INK, 'right', 'bold');
      ry += 22;
    }
    ctx.strokeStyle = DIM;
    ctx.beginPath();
    ctx.moveTo(x + 48, ry - 8);
    ctx.lineTo(x + w - 48, ry - 8);
    ctx.stroke();
    text('Net profit', x + 48, ry + 26, 22, INK, 'left', 'bold');
    text(`${l.net >= 0 ? '+' : ''}$${l.net.toLocaleString('en-US')}`, x + w - 48, ry + 26, 26, l.net >= 0 ? GOOD : BAD, 'right', 'bold');
    ry += 48;
    const stars = l.stars ?? dayStars({
      net: l.net, served: l.served, lost: l.lost, avoidableTotal: l.avoidable?.total ?? 0,
    });
    text(`Day rating ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)} ${stars}/5`, VIEW.width / 2, ry, 20, GOLD, 'center', 'bold');
    ry += 19;
    if (l.best) {
      text(`Best stall: ${l.best.name} +$${l.best.revenue.toLocaleString('en-US')} (${l.best.served} served)`, VIEW.width / 2, ry, 19, GOLD, 'center', 'bold');
      ry += 19;
    }
    if (l.worst && l.worst.name !== l.best?.name) {
      const worstLine = l.worst.served > 0
        ? `Worst stall: ${l.worst.name} +$${l.worst.revenue.toLocaleString('en-US')} (${l.worst.served} served) — reprice, staff or pair it`
        : `Worst stall: ${l.worst.name} sold nothing — reprice, staff or pair it`;
      text(worstLine, VIEW.width / 2, ry, 17, l.worst.margin < 0 ? BAD : INK, 'center', 'bold');
      ry += 19;
    }
    if (l.avoidable) {
      if (l.avoidable.total > 0) {
        text(`Avoidable loss $${l.avoidable.total.toLocaleString('en-US')} — ${l.avoidable.lostGuests} lost${l.avoidable.rivalGuests ? `, ${l.avoidable.rivalGuests} to rival` : ''}, ${l.avoidable.spoiledUnits} spoiled`, VIEW.width / 2, ry, 18, BAD, 'center', 'bold');
      } else {
        text('Avoidable loss $0 — clean night, nothing wasted', VIEW.width / 2, ry, 18, GOOD, 'center', 'bold');
      }
      ry += 19;
    }
    if (l.kinds) {
      text(`Crowd: ${crowdMix(l.kinds)}`, VIEW.width / 2, ry, 17, INK, 'center');
      ry += 19;
    }
    if (l.synergies) {
      text(`Synergy pairs: ${l.synergies.count} active (+10% each)`, VIEW.width / 2, ry, 17, GOLD, 'center', 'bold');
      ry += 19;
    }
    if (l.rival) {
      if (l.rival.lostGuests > 0) {
        text(`Rival ${l.rival.typeName} $${l.rival.price} — lost ${l.rival.lostGuests} guests ($${l.rival.lostValue.toLocaleString('en-US')})`, VIEW.width / 2, ry, 17, BAD, 'center', 'bold');
      } else {
        text(`Rival ${l.rival.typeName} $${l.rival.price} — beaten, nobody defected`, VIEW.width / 2, ry, 17, GOOD, 'center', 'bold');
      }
      ry += 19;
    }
    const medals = medalSummary(state);
    if (l.medals?.fresh?.length) {
      text(`Medals ${medals.count}/${medals.total} · New: ${l.medals.fresh.join(', ')}`, VIEW.width / 2, ry, 17, GOLD, 'center', 'bold');
    } else if (medals.next) {
      text(`Medals ${medals.count}/${medals.total} · Next: ${medals.next.name}`, VIEW.width / 2, ry, 17, GOLD, 'center', 'bold');
    } else {
      text(`Medals ${medals.count}/${medals.total} — every medal earned`, VIEW.width / 2, ry, 17, GOLD, 'center', 'bold');
    }
    ry += 19;
    if (l.edict) {
      text(`Edict: ${l.edict.name} (${l.edict.blurb})`, VIEW.width / 2, ry, 17, GOLD, 'center', 'bold');
    } else {
      text('Edict: none tonight', VIEW.width / 2, ry, 17, DIM, 'center');
    }
    ry += 19;
    if (l.contract) {
      text(`Contract: ${l.contract.name} (${l.contract.blurb})`, VIEW.width / 2, ry, 17, GOLD, 'center', 'bold');
    } else {
      text('Contract: none this season', VIEW.width / 2, ry, 17, DIM, 'center');
    }
    ry += 19;
    if (l.loan) {
      text(`Bank loan $${l.loan.toLocaleString('en-US')} out · interest -$${(l.loanInterest ?? 0).toLocaleString('en-US')} tonight (L to repay)`, VIEW.width / 2, ry, 17, GOLD, 'center', 'bold');
    } else {
      text('Bank loan: none (L to borrow $400)', VIEW.width / 2, ry, 17, DIM, 'center');
    }
    ry += 19;
    text(`${l.seasonName ?? seasonOf(state).name} · Cash $${state.money.toLocaleString('en-US')} · Worth $${netWorth(state).toLocaleString('en-US')} / $${GOAL_NET_WORTH.toLocaleString('en-US')}`, VIEW.width / 2, ry, 17, DIM, 'center');
    const fc = tomorrowForecast(state);
    text(`Tomorrow: ${fc.band} — ${fc.weatherName} · ${fc.eventName}`, VIEW.width / 2, ry + 28, 18, GOLD, 'center', 'bold');
    text(`trend ${fc.trendName}${fc.rival ? ` · Rival ${fc.rivalTypeName} $${fc.rivalPrice}` : ''}${fc.criticTomorrow ? ' · Critic night 21:20' : ''}${fc.seasonTurnsTomorrow ? ` · ${fc.tomorrowSeasonName} tomorrow!` : ''} — plan stock, prices, staff`, VIEW.width / 2, ry + 52, 16, INK, 'center');
    const outlook = outlookForecast(state);
    if (outlook.length > 1) {
      text(`${outlook.length}-night outlook D${outlook[0].day}–D${outlook[outlook.length - 1].day}: ${outlook.map((o) => o.band).join(' · ')}`, VIEW.width / 2, ry + 76, 15, DIM, 'center');
    }
    text('Click or press Space for the next day', VIEW.width / 2, y + h - 34, 18, GOLD, 'center', 'bold');
  }

  function drawOver(state, ui) {
    ctx.fillStyle = 'rgba(16, 12, 34, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 680;
    const h = 300;
    const x = (VIEW.width - w) / 2;
    const y = 190;
    roundRect(x, y, w, h, 18, 'rgba(24, 18, 46, 0.97)', GOLD);
    text(ui.overTitle ?? 'Game over', VIEW.width / 2, y + 76, 40, GOLD, 'center', 'bold');
    text(ui.overText ?? '', VIEW.width / 2, y + 120, 18, INK, 'center');
    text(`Days traded ${state.ledger.length} · Guests served ${state.totals.served} · Revenue $${state.totals.revenue.toLocaleString('en-US')}`, VIEW.width / 2, y + 162, 16, DIM, 'center');
    text(`Final net worth $${netWorth(state).toLocaleString('en-US')}`, VIEW.width / 2, y + 190, 18, INK, 'center', 'bold');
    text(`Medals earned ${medalSummary(state).count}/${medalSummary(state).total}`, VIEW.width / 2, y + 216, 16, DIM, 'center');
    text('Click or press Space to play again', VIEW.width / 2, y + 248, 18, GOLD, 'center', 'bold');
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(16, 12, 34, 0.5)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('PAUSED', VIEW.width / 2, VIEW.height / 2, 44, INK, 'center', 'bold');
    text('Space to resume', VIEW.width / 2, VIEW.height / 2 + 36, 18, DIM, 'center');
  }

  /** Paint one frame of `state` on `screen` with panel state `ui`. */
  function draw(state, screen, ui) {
    drawBackground(state);
    for (let i = 0; i < state.slots.length; i += 1) {
      drawSlotBase(i, ui);
      if (state.slots[i]) drawBuilding(state, i);
      else drawEmptySlot(i);
    }
    drawSynergies(state);
    drawCustomers(state);
    drawWeather(state);
    drawHud(state, ui);
    drawPanel(state, ui);
    drawBanner(state, ui);
    drawRival(state);
    if (screen === SCREEN_TITLE) drawTitle(state);
    else if (screen === SCREEN_PROFIT) drawProfit(state);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, ui);
  }

  return { draw };
}

/** The four HUD buttons (sound, pause, speed, end day). */
export function hudButtons(ui) {
  const soundOn = ui.sound !== false;
  return [
    { id: 'sound', x: 926, y: 10, w: 78, h: 36, label: soundOn ? 'Sound On' : 'Sound Off', active: soundOn },
    { id: 'pause', x: 1010, y: 10, w: 78, h: 36, label: 'Pause', active: false },
    { id: 'speed', x: 1096, y: 10, w: 78, h: 36, label: `Speed ${ui.speed ?? 1}x`, active: (ui.speed ?? 1) > 1 },
    { id: 'endday', x: 1182, y: 10, w: 84, h: 36, label: 'End Day', active: false },
  ];
}

/**
 * Every clickable rectangle of the side panel for the current ui state: tabs on top,
 * then the build cards, building controls, staff rows or nothing for the ledger.
 * Input hit-tests this same list.
 */
export function panelButtons(state, ui) {
  const buttons = [];
  const tabY = PANEL.y + 12;
  const tabW = (PANEL.w - 32) / 3;
  const contextLabel = ui.selected >= 0 && state.slots[ui.selected] ? 'Building' : 'Build';
  buttons.push({ id: 'tab:context', kind: 'tab', x: PANEL.x + 12, y: tabY, w: tabW, h: 34, label: contextLabel, active: ui.panel === 'build' || ui.panel === 'building' });
  buttons.push({ id: 'tab:staff', kind: 'tab', x: PANEL.x + 16 + tabW, y: tabY, w: tabW, h: 34, label: 'Staff', active: ui.panel === 'staff' });
  buttons.push({ id: 'tab:ledger', kind: 'tab', x: PANEL.x + 20 + tabW * 2, y: tabY, w: tabW, h: 34, label: 'Ledger', active: ui.panel === 'ledger' });

  if (ui.panel === 'build' && ui.selected >= 0 && !state.slots[ui.selected]) {
    let y = PANEL.y + 58;
    for (const id of BUILDING_IDS) {
      const spec = BUILDINGS[id];
      buttons.push({
        id: `build:${id}`, kind: 'card',
        x: PANEL.x + 12, y, w: PANEL.w - 24, h: 44,
        label: spec.name, sub: spec.blurb, price: `$${spec.cost}`,
        disabled: state.money < spec.cost,
      });
      y += 48;
    }
  } else if (ui.panel === 'building' && ui.selected >= 0 && state.slots[ui.selected]) {
    const b = state.slots[ui.selected];
    const spec = BUILDINGS[b.type];
    let y = PANEL.y + 294;
    if (spec.kind === 'sell') {
      buttons.push({ id: 'price-', kind: 'btn', x: PANEL.x + 12, y, w: 110, h: 36, label: 'Price −$1' });
      buttons.push({ id: 'price+', kind: 'btn', x: PANEL.x + 130, y, w: 110, h: 36, label: 'Price +$1' });
      buttons.push({ id: 'restock', kind: 'btn', x: PANEL.x + 248, y, w: 124, h: 36, label: 'Restock +10' });
      y += 46;
      buttons.push({ id: 'autorestock', kind: 'btn', x: PANEL.x + 12, y, w: 228, h: 36, label: `Auto-restock: ${b.autoRestock ? 'ON' : 'OFF'}` });
      y += 46;
    }
    const up = upgradeCost(b);
    buttons.push({
      id: 'upgrade', kind: 'btn', x: PANEL.x + 12, y, w: 228, h: 36,
      label: up === null ? 'Max level' : `Upgrade $${up}`, disabled: up === null || state.money < up,
    });
    buttons.push({ id: 'demolish', kind: 'btn', x: PANEL.x + 248, y, w: 124, h: 36, label: 'Demolish' });
  } else if (ui.panel === 'staff') {
    let y = PANEL.y + 152;
    state.staff.forEach((member, i) => {
      const where = member.slot >= 0 && state.slots[member.slot]
        ? BUILDINGS[state.slots[member.slot].type].name
        : 'unassigned';
      const roleName = STAFF_ROLES[member.role]?.name ?? 'Cook';
      buttons.push({ id: `assign:${i}`, kind: 'row', x: PANEL.x + 12, y, w: PANEL.w - 24, h: 32, label: `${member.name} · ${roleName} → ${where}`, price: 'assign' });
      y += 38;
      buttons.push({ id: `fire:${i}`, kind: 'btn', x: PANEL.x + 12, y, w: 120, h: 30, label: `Fire ${member.name}` });
      y += 38;
    });
    buttons.push({
      id: 'hire', kind: 'btn', x: PANEL.x + 12, y: PANEL.y + PANEL.h - 52, w: PANEL.w - 24, h: 40,
      label: 'Hire staff — Cook / Host / Hawker', disabled: state.staff.length >= MAX_STAFF,
    });
  }
  return buttons;
}
