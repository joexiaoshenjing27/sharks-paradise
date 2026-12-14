import { CONFIG } from '../config.js';
import { SeededRNG } from '../rng.js';
import { FLOOR1_GAMES } from './floor1.js';

/**
 * Pure Rules & 100,000-Round Self-Test Modules for the 10 Floor 2 & Floor 3 Tables:
 * Floor 2: Penguin Cross, Crash, HiLo, Keno, Plinko, Money Wheel
 * Floor 3: Dragon Tower, 1P Poker, Mine Sweeper, Baccarat
 */

// ---------------------------------------------------------------------------
// 7. PENGUIN CROSS (Step-by-step ice crossing with cash out)
// ---------------------------------------------------------------------------
export const PenguinCrossGame = {
  id: 'penguin_cross',
  name: CONFIG.GAMES.PENGUIN_CROSS.name,

  multiplierAt(step) {
    const cfg = CONFIG.GAMES.PENGUIN_CROSS;
    if (step <= 0) return 1.0;
    return Number(((1 - cfg.houseEdge) / Math.pow(cfg.safeChance, step)).toFixed(2));
  },

  stepForward(state, rng) {
    const cfg = CONFIG.GAMES.PENGUIN_CROSS;
    if (state.done) return state;
    const safe = rng.next() < cfg.safeChance;
    if (!safe) {
      state.done = true;
      state.failed = true;
      state.result = { payout: 0, net: -state.bet, won: false, outcome: `🐧 Splash! Fell through the ice on step ${state.step + 1}!` };
    } else {
      state.step++;
      state.mult = this.multiplierAt(state.step);
      if (state.step >= cfg.maxSteps) {
        return this.cashOut(state);
      }
    }
    return state;
  },

  cashOut(state) {
    if (state.done) return state;
    state.done = true;
    const payout = Math.round(state.bet * state.mult);
    state.result = { payout, net: payout - state.bet, won: payout > state.bet, outcome: `🐧 Crossed ${state.step} ice tiles — Cashed out at ${state.mult}x!` };
    return state;
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-penguin');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      let st = { bet, step: 0, mult: 1, done: false, failed: false, result: null };
      const targetSteps = (i % 4) + 1;
      for (let s = 0; s < targetSteps && !st.done; s++) st = this.stepForward(st, rng);
      if (!st.done) st = this.cashOut(st);
      totalBet += bet;
      totalPayout += st.result.payout;
      if (st.result.payout < 0) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.PENGUIN_CROSS.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

// ---------------------------------------------------------------------------
// 8. CRASH (Rocket multiplier with cash-out target)
// ---------------------------------------------------------------------------
export const CrashGame = {
  id: 'crash',
  name: CONFIG.GAMES.CRASH.name,

  sampleCrashPoint(rng) {
    const cfg = CONFIG.GAMES.CRASH;
    const u = Math.max(0.0001, rng.next());
    const raw = (1 - cfg.houseEdge) / u;
    return Math.min(cfg.maxMultiplier, Math.max(1.0, Math.floor(raw * 100) / 100));
  },

  play(bet, action, rng) {
    const target = Math.max(1.05, Number(action.cashoutAt || 2.0));
    const crashAt = this.sampleCrashPoint(rng);
    const won = crashAt >= target;
    const payout = won ? Math.round(bet * target) : 0;
    return {
      payout,
      net: payout - bet,
      won,
      outcome: won ? `🚀 Cashed out at ${target.toFixed(2)}x! (Crashed at ${crashAt.toFixed(2)}x)` : `💥 Rocket crashed at ${crashAt.toFixed(2)}x!`,
      details: { crashAt, target },
    };
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-crash');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      const target = i % 2 === 0 ? 2.0 : 3.0;
      const r = this.play(bet, { cashoutAt: target }, rng);
      totalBet += bet;
      totalPayout += r.payout;
      const expected = r.details.crashAt >= target ? Math.round(bet * target) : 0;
      if (r.payout !== expected) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.CRASH.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

// ---------------------------------------------------------------------------
// 9. HILO (Center dial reference + Above/Below)
// ---------------------------------------------------------------------------
export const HiLoGame = {
  id: 'hilo',
  name: CONFIG.GAMES.HILO.name,

  getMultiplier(dial, guess) {
    const cfg = CONFIG.GAMES.HILO;
    const d = Math.max(cfg.minDial, Math.min(cfg.maxDial, Number(dial)));
    const prob = guess === 'above' ? (100 - d) / 100 : d / 100;
    return Number(((1 - cfg.houseEdge) / Math.max(0.05, prob)).toFixed(2));
  },

  play(bet, action, rng) {
    const dial = Number(action.dial ?? 50);
    const guess = action.guess || 'above';
    const arrow = rng.next() * 100;
    const won = guess === 'above' ? arrow > dial : arrow < dial;
    const mult = this.getMultiplier(dial, guess);
    const payout = won ? Math.round(bet * mult) : 0;
    return {
      payout,
      net: payout - bet,
      won,
      outcome: `Arrow stopped at ${arrow.toFixed(1)} (Dial ${dial} · ${guess.toUpperCase()})`,
      details: { arrow, dial, guess, mult },
    };
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-hilo');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      const dial = i % 2 === 0 ? 50 : 75;
      const guess = i % 2 === 0 ? 'above' : 'below';
      const r = this.play(bet, { dial, guess }, rng);
      totalBet += bet;
      totalPayout += r.payout;
      const expected = r.won ? Math.round(bet * r.details.mult) : 0;
      if (r.payout !== expected) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.HILO.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

// ---------------------------------------------------------------------------
// 10. KENO (5x5 grid, pick 1-6 tiles, 8 diamonds drawn)
// ---------------------------------------------------------------------------
export const KenoGame = {
  id: 'keno',
  name: CONFIG.GAMES.KENO.name,

  play(bet, action, rng) {
    const cfg = CONFIG.GAMES.KENO;
    const picks = (action.picks && action.picks.length ? action.picks : [0, 6, 12, 18]).slice(0, cfg.maxPicks);
    const pool = Array.from({ length: cfg.gridSize }, (_, i) => i);
    const drawn = rng.shuffle(pool).slice(0, cfg.drawCount);
    const drawnSet = new Set(drawn);
    const hits = picks.filter((p) => drawnSet.has(p)).length;
    const table = cfg.paytables[picks.length] || cfg.paytables[1];
    const mult = table[hits] || 0;
    const payout = Math.round(bet * mult);
    return {
      payout,
      net: payout - bet,
      won: payout > bet,
      outcome: `💎 Matched ${hits}/${picks.length} diamonds (${mult}x)`,
      details: { picks, drawn, hits, mult },
    };
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-keno');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      const r = this.play(bet, { picks: [0, 6, 12, 18] }, rng);
      totalBet += bet;
      totalPayout += r.payout;
      if (r.payout !== Math.round(bet * r.details.mult)) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.KENO.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

// ---------------------------------------------------------------------------
// 11. PLINKO (8-row peg field, binomial path + edge multipliers up to 24x)
// ---------------------------------------------------------------------------
export const PlinkoGame = {
  id: 'plinko',
  name: CONFIG.GAMES.PLINKO.name,

  play(bet, _action, rng) {
    const cfg = CONFIG.GAMES.PLINKO;
    const path = [];
    let rightCount = 0;
    for (let r = 0; r < cfg.rows; r++) {
      const dir = rng.next() < 0.5 ? 0 : 1;
      path.push(dir);
      rightCount += dir;
    }
    const mult = cfg.multipliers[rightCount];
    const payout = Math.round(bet * mult);
    return {
      payout,
      net: payout - bet,
      won: payout > bet,
      outcome: `Ball landed in slot #${rightCount + 1} (${mult}x)`,
      details: { slot: rightCount, path, mult },
    };
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-plinko');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      const r = this.play(bet, {}, rng);
      totalBet += bet;
      totalPayout += r.payout;
      if (r.payout !== Math.round(bet * r.details.mult)) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.PLINKO.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

// ---------------------------------------------------------------------------
// 12. MONEY WHEEL (Bet on a color up to rare 10x Gold)
// ---------------------------------------------------------------------------
export const MoneyWheelGame = {
  id: 'money_wheel',
  name: CONFIG.GAMES.MONEY_WHEEL.name,

  play(bet, action, rng) {
    const cols = CONFIG.GAMES.MONEY_WHEEL.colors;
    const pick = action.colorId || 'green';
    const totalW = cols.reduce((s, c) => s + c.weight, 0);
    let roll = rng.next() * totalW;
    let landed = cols[cols.length - 1];
    for (const c of cols) {
      roll -= c.weight;
      if (roll <= 0) { landed = c; break; }
    }
    const won = landed.id === pick;
    const payout = won ? Math.round(bet * landed.mult) : 0;
    return {
      payout,
      net: payout - bet,
      won,
      outcome: `Wheel stopped on ${landed.label} (${landed.mult}x)`,
      details: { landed },
    };
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-moneywheel');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    const pickIds = CONFIG.GAMES.MONEY_WHEEL.colors.map((c) => c.id);
    for (let i = 0; i < rounds; i++) {
      const pick = pickIds[i % pickIds.length];
      const r = this.play(bet, { colorId: pick }, rng);
      totalBet += bet;
      totalPayout += r.payout;
      const expected = r.details.landed.id === pick ? Math.round(bet * r.details.landed.mult) : 0;
      if (r.payout !== expected) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.MONEY_WHEEL.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

// ---------------------------------------------------------------------------
// 13. DRAGON TOWER (5 levels, 3 tiles/level, 1 Dragon Eye)
// ---------------------------------------------------------------------------
export const DragonTowerGame = {
  id: 'dragon_tower',
  name: CONFIG.GAMES.DRAGON_TOWER.name,

  multiplierAt(level) {
    const cfg = CONFIG.GAMES.DRAGON_TOWER;
    if (level <= 0) return 1.0;
    const safeProb = (cfg.tilesPerLevel - 1) / cfg.tilesPerLevel;
    return Number(((1 - cfg.houseEdge) / Math.pow(safeProb, level)).toFixed(2));
  },

  pickTile(state, tileIndex, rng) {
    const cfg = CONFIG.GAMES.DRAGON_TOWER;
    if (state.done) return state;
    const eyeTile = rng.int(0, cfg.tilesPerLevel - 1);
    state.history.push({ level: state.level, pick: tileIndex, eyeTile });
    if (tileIndex === eyeTile) {
      state.done = true;
      state.failed = true;
      state.result = { payout: 0, net: -state.bet, won: false, outcome: `🐉 Awakened the Dragon Eye on Level ${state.level + 1}!` };
    } else {
      state.level++;
      state.mult = this.multiplierAt(state.level);
      if (state.level >= cfg.levels) return this.cashOut(state);
    }
    return state;
  },

  cashOut(state) {
    if (state.done) return state;
    state.done = true;
    const payout = Math.round(state.bet * state.mult);
    state.result = { payout, net: payout - state.bet, won: payout > state.bet, outcome: `🐉 Climbed to Level ${state.level} — Won ${state.mult}x!` };
    return state;
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-dragon');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      let st = { bet, level: 0, mult: 1, done: false, failed: false, history: [], result: null };
      const target = (i % 3) + 1;
      for (let lv = 0; lv < target && !st.done; lv++) st = this.pickTile(st, i % 3, rng);
      if (!st.done) st = this.cashOut(st);
      totalBet += bet;
      totalPayout += st.result.payout;
      if (st.result.payout < 0) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.DRAGON_TOWER.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

// ---------------------------------------------------------------------------
// 14. 1P POKER (4-card draw poker — hold & draw once)
// ---------------------------------------------------------------------------
const POKER_RANKS = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const POKER_SUITS = ['♠','♥','♦','♣'];

function makeDeck(rng) {
  const deck = [];
  for (let r = 0; r < 13; r++) for (let s = 0; s < 4; s++) deck.push({ r, s, label: POKER_RANKS[r] + POKER_SUITS[s] });
  return rng.shuffle(deck);
}

function eval4CardHand(cards) {
  const counts = {};
  for (const c of cards) counts[c.r] = (counts[c.r] || 0) + 1;
  const freqs = Object.values(counts).sort((a, b) => b - a);
  const isFlush = cards.every((c) => c.s === cards[0].s);
  const rs = cards.map((c) => c.r).sort((a, b) => a - b);
  const isStraight = (rs[3] - rs[0] === 3 && new Set(rs).size === 4) || (rs.join(',') === '0,1,2,12');

  if (isStraight && isFlush) return { rank: 'straight_flush', label: 'Straight Flush' };
  if (freqs[0] === 4) return { rank: 'four_kind', label: 'Four of a Kind' };
  if (isFlush) return { rank: 'flush', label: 'Flush' };
  if (isStraight) return { rank: 'straight', label: 'Straight' };
  if (freqs[0] === 3) return { rank: 'three_kind', label: 'Three of a Kind' };
  if (freqs[0] === 2 && freqs[1] === 2) return { rank: 'two_pair', label: 'Two Pair' };
  if (freqs[0] === 2) return { rank: 'pair', label: 'Pair' };
  return { rank: 'none', label: 'High Card' };
}

export const Poker1PGame = {
  id: 'poker_1p',
  name: CONFIG.GAMES.POKER_1P.name,

  deal(bet, rng) {
    const deck = makeDeck(rng);
    const hand = deck.splice(0, CONFIG.GAMES.POKER_1P.handSize);
    return { bet, deck, hand, holds: [false, false, false, false], done: false, result: null };
  },

  draw(state) {
    if (state.done) return state;
    for (let i = 0; i < state.hand.length; i++) {
      if (!state.holds[i]) state.hand[i] = state.deck.pop();
    }
    const ev = eval4CardHand(state.hand);
    const mult = CONFIG.GAMES.POKER_1P.payouts[ev.rank] || 0;
    const payout = Math.round(state.bet * mult);
    state.done = true;
    state.result = { payout, net: payout - state.bet, won: payout > state.bet, outcome: `🃏 ${ev.label} (${mult}x)` };
    return state;
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-poker');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      const st = this.deal(bet, rng);
      // Hold any paired ranks
      const freq = {};
      for (const c of st.hand) freq[c.r] = (freq[c.r] || 0) + 1;
      st.holds = st.hand.map((c) => freq[c.r] >= 2);
      this.draw(st);
      totalBet += bet;
      totalPayout += st.result.payout;
      if (st.result.payout < 0) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.POKER_1P.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

// ---------------------------------------------------------------------------
// 15. MINE SWEEPER (5x5 grid, player sets mines, cash out anytime)
// ---------------------------------------------------------------------------
export const MineSweeperGame = {
  id: 'mine_sweeper',
  name: CONFIG.GAMES.MINE_SWEEPER.name,

  multiplierAt(mines, safeRevealed) {
    const cfg = CONFIG.GAMES.MINE_SWEEPER;
    if (safeRevealed <= 0) return 1.0;
    let prob = 1.0;
    for (let i = 0; i < safeRevealed; i++) {
      prob *= (cfg.gridSize - mines - i) / (cfg.gridSize - i);
    }
    return Number(((1 - cfg.houseEdge) / prob).toFixed(2));
  },

  start(bet, mines, rng) {
    const cfg = CONFIG.GAMES.MINE_SWEEPER;
    const pool = Array.from({ length: cfg.gridSize }, (_, i) => i);
    const mineSet = new Set(rng.shuffle(pool).slice(0, mines));
    return { bet, mines, mineSet, revealed: new Set(), mult: 1.0, done: false, hitMine: false, result: null };
  },

  reveal(state, idx) {
    if (state.done || state.revealed.has(idx)) return state;
    state.revealed.add(idx);
    if (state.mineSet.has(idx)) {
      state.done = true;
      state.hitMine = true;
      state.result = { payout: 0, net: -state.bet, won: false, outcome: '💣 BOOM! Hit a mine!' };
    } else {
      state.mult = this.multiplierAt(state.mines, state.revealed.size);
      if (state.revealed.size >= CONFIG.GAMES.MINE_SWEEPER.gridSize - state.mines) {
        return this.cashOut(state);
      }
    }
    return state;
  },

  cashOut(state) {
    if (state.done) return state;
    state.done = true;
    const payout = Math.round(state.bet * state.mult);
    state.result = { payout, net: payout - state.bet, won: payout > state.bet, outcome: `💎 Cleared ${state.revealed.size} safe tiles — Cashed out ${state.mult}x!` };
    return state;
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-mines');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      const st = this.start(bet, 5, rng);
      for (let k = 0; k < 3 && !st.done; k++) this.reveal(st, k);
      if (!st.done) this.cashOut(st);
      totalBet += bet;
      totalPayout += st.result.payout;
      if (st.result.payout < 0) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.MINE_SWEEPER.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

// ---------------------------------------------------------------------------
// 16. BACCARAT (Standard 3rd-card Punto Banco rules)
// ---------------------------------------------------------------------------
function drawBacCard(rng) {
  const v = rng.int(1, 13);
  return v >= 10 ? 0 : v;
}

export const BaccaratGame = {
  id: 'baccarat',
  name: CONFIG.GAMES.BACCARAT.name,

  play(bet, action, rng) {
    const side = action.side || 'banker';
    const p = [drawBacCard(rng), drawBacCard(rng)];
    const b = [drawBacCard(rng), drawBacCard(rng)];
    let pTot = (p[0] + p[1]) % 10;
    let bTot = (b[0] + b[1]) % 10;

    if (pTot < 8 && bTot < 8) {
      let p3 = null;
      if (pTot <= 5) {
        p3 = drawBacCard(rng);
        p.push(p3);
        pTot = (pTot + p3) % 10;
      }
      if (p3 === null) {
        if (bTot <= 5) { b.push(drawBacCard(rng)); bTot = b.reduce((a, c) => a + c, 0) % 10; }
      } else {
        const bankerDraws =
          bTot <= 2 ||
          (bTot === 3 && p3 !== 8) ||
          (bTot === 4 && p3 >= 2 && p3 <= 7) ||
          (bTot === 5 && p3 >= 4 && p3 <= 7) ||
          (bTot === 6 && (p3 === 6 || p3 === 7));
        if (bankerDraws) { b.push(drawBacCard(rng)); bTot = b.reduce((a, c) => a + c, 0) % 10; }
      }
    }

    const winner = pTot > bTot ? 'player' : (bTot > pTot ? 'banker' : 'tie');
    const cfg = CONFIG.GAMES.BACCARAT.payouts;
    let payout = 0;
    if (winner === side) payout = Math.round(bet * cfg[side]);
    else if (winner === 'tie' && side !== 'tie') payout = bet; // Tie pushes Player/Banker bets

    return {
      payout,
      net: payout - bet,
      won: payout > bet,
      outcome: `Player ${pTot} vs Banker ${bTot} — ${winner.toUpperCase()} wins!`,
      details: { p, b, pTot, bTot, winner },
    };
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-baccarat');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      const side = i % 2 === 0 ? 'player' : 'banker';
      const r = this.play(bet, { side }, rng);
      totalBet += bet;
      totalPayout += r.payout;
      if (r.payout < 0) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.BACCARAT.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

export const ALL_GAMES = {
  ...FLOOR1_GAMES,
  penguin_cross: PenguinCrossGame,
  crash: CrashGame,
  hilo: HiLoGame,
  keno: KenoGame,
  plinko: PlinkoGame,
  money_wheel: MoneyWheelGame,
  dragon_tower: DragonTowerGame,
  poker_1p: Poker1PGame,
  mine_sweeper: MineSweeperGame,
  baccarat: BaccaratGame,
};
