// Synthesized sound for Senja Market Tycoon: every effect is a few WebAudio
// oscillators — no audio files, no network, nothing to load. A coin chime
// lands with each sale (the same moment the coin floater pops), a wooden
// thock marks building, a rising pair marks an upgrade, a short jingle
// closes the day, a two-note sting announces the critic's stars, and a low
// blip prices a guest lost to the rival cart. Sound starts on the first
// click or key press (browsers require a gesture) and the HUD Sound button
// or the M key mutes it; the choice lives in the ui state, never in the
// simulation, so seeded runs and staged screenshots stay deterministic.
// Outside a browser (headless tests) every call is a safe no-op.

/** Master volume for every synthesized effect (0..1). */
export const SOUND_VOLUME = 0.5;
/** Minimum seconds between two coin chimes, so 3x speed never piles up. */
export const COIN_MIN_GAP = 0.06;

/**
 * Create the sound controller: { unlock, toggle, enabled, coinChime,
 * buildThock, upgradeChime, dayEndJingle, criticSting, rivalBlip,
 * buttonTick }. The AudioContext is created lazily by unlock() on the
 * first user gesture; before that (and when muted) every effect is silent.
 */
export function createAudio() {
  let ctx = null;
  let master = null;
  let enabled = true;
  let lastCoinAt = -1;

  /** Create (or resume) the AudioContext; safe anywhere, never throws. */
  function unlock() {
    try {
      if (typeof window === 'undefined') return;
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      if (!ctx) {
        ctx = new Ctor();
        master = ctx.createGain();
        master.gain.value = SOUND_VOLUME;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
    } catch {
      ctx = null;
      master = null;
    }
  }

  /** One oscillator note: frequency (Hz), length (s), wave, peak gain, delay (s). */
  function tone(freq, seconds, type = 'sine', peak = 0.12, delay = 0, slideTo = null) {
    if (!enabled || !ctx || !master) return;
    try {
      const at = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, at);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + seconds);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(peak, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
      osc.connect(gain);
      gain.connect(master);
      osc.start(at);
      osc.stop(at + seconds + 0.02);
    } catch {
      // A failed note must never break the market.
    }
  }

  return {
    unlock,
    /** Flip sound on/off; returns the new enabled state. */
    toggle() {
      enabled = !enabled;
      if (enabled) unlock();
      return enabled;
    },
    /** True while sound is on (the HUD button reads this via the ui). */
    enabled: () => enabled,
    /** Two bright blips as a guest pays — throttled so fast days stay musical. */
    coinChime() {
      if (!enabled || !ctx) return;
      const now = ctx.currentTime;
      if (now - lastCoinAt < COIN_MIN_GAP) return;
      lastCoinAt = now;
      tone(1318, 0.07, 'sine', 0.09);
      tone(1975, 0.12, 'sine', 0.07, 0.05);
    },
    /** A low wooden thock when a building goes up (or comes down). */
    buildThock() {
      tone(170, 0.16, 'triangle', 0.2, 0, 90);
    },
    /** A rising pair when a stall is upgraded. */
    upgradeChime() {
      tone(784, 0.1, 'triangle', 0.12);
      tone(1175, 0.16, 'triangle', 0.12, 0.08);
    },
    /** A four-note jingle as the day settles into the profit ledger. */
    dayEndJingle() {
      tone(523, 0.12, 'triangle', 0.13);
      tone(659, 0.12, 'triangle', 0.13, 0.11);
      tone(784, 0.12, 'triangle', 0.13, 0.22);
      tone(1046, 0.24, 'triangle', 0.14, 0.33);
    },
    /** A two-note sting the moment the critic's stars land. */
    criticSting() {
      tone(988, 0.12, 'sine', 0.12);
      tone(659, 0.2, 'sine', 0.11, 0.12);
    },
    /** A low blip for a guest lost to the rival cart's undercut. */
    rivalBlip() {
      tone(147, 0.14, 'square', 0.05, 0, 110);
    },
    /** A tiny tick for panel buttons (restock, prices, speed). */
    buttonTick() {
      tone(880, 0.05, 'sine', 0.06);
    },
  };
}
