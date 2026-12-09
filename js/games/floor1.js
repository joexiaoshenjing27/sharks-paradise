import { CONFIG } from '../config.js';
import { SeededRNG } from '../rng.js';

/**
 * Pure Rules & Payout Modules for all 6 Floor 1 Tables.
 * Zero Three.js or DOM dependencies — each game takes (bet, action, rng)
 * and returns { payout, net, won, outcome, details }, plus a 100,000-round selfTest().
 */

// ---------------------------------------------------------------------------
// 1. ROULETTE
// ---------------------------------------------------------------------------
export const RouletteGame = {
  id: 'roulette',
  name: CONFIG.GAMES.ROULETTE.name,

  play(bet, action, rng) {
    const cfg = CONFIG.GAMES.ROULETTE;
    const pocket = rng.int(0, cfg.wheelSize - 1);
    const isRed = cfg.redNumbers.includes(pocket);
    const color = pocket === 0 ? 'green' : (isRed ? 'red' : 'black');

    let mult = 0;
    const type = action.betType || 'red';
    if (type === 'red' && color === 'red') mult = cfg.payouts.red;
    else if (type === 'black' && color === 'black') mult = cfg.payouts.black;
    else if (type === 'odd' && pocket !== 0 && pocket % 2 === 1) mult = cfg.payouts.odd;
    else if (type === 'even' && pocket !== 0 && pocket % 2 === 0) mult = cfg.payouts.even;
    else if (type === 'low' && pocket >= 1 && pocket <= 18) mult = cfg.payouts.low;
    else if (type === 'high' && pocket >= 19 && pocket <= 36) mult = cfg.payouts.high;
    else if (type === 'dozen1' && pocket >= 1 && pocket <= 12) mult = cfg.payouts.dozen;
    else if (type === 'dozen2' && pocket >= 13 && pocket <= 24) mult = cfg.payouts.dozen;
    else if (type === 'dozen3' && pocket >= 25 && pocket <= 36) mult = cfg.payouts.dozen;
    else if (type === 'single' && pocket === Number(action.number)) mult = cfg.payouts.single;

    const payout = Math.round(bet * mult);
    return {
      payout,
      net: payout - bet,
      won: payout > bet,
      outcome: `Landed on ${pocket} (${color.toUpperCase()})`,
      details: { pocket, color, mult },
    };
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-roulette');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      const action = i % 2 === 0 ? { betType: 'red' } : { betType: 'single', number: 17 };
      const r = this.play(bet, action, rng);
      totalBet += bet;
      totalPayout += r.payout;
      const expected = action.betType === 'red'
        ? (r.details.color === 'red' ? bet * CONFIG.GAMES.ROULETTE.payouts.red : 0)
        : (r.details.pocket === 17 ? bet * CONFIG.GAMES.ROULETTE.payouts.single : 0);
      if (r.payout !== expected) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.ROULETTE.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

// ---------------------------------------------------------------------------
// 2. WHEEL OF FORTUNE
// ---------------------------------------------------------------------------
export const WheelOfFortuneGame = {
  id: 'wheel_of_fortune',
  name: CONFIG.GAMES.WHEEL_OF_FORTUNE.name,

  spinSegment(rng) {
    const segs = CONFIG.GAMES.WHEEL_OF_FORTUNE.segments;
    const totalW = segs.reduce((s, x) => s + x.weight, 0);
    let roll = rng.next() * totalW;
    for (const seg of segs) {
      roll -= seg.weight;
      if (roll <= 0) return seg;
    }
    return segs[segs.length - 1];
  },

  play(bet, action, rng) {
    const pick = action.segmentId || 'gold';
    const landed = this.spinSegment(rng);
    let mult = 0;
    let status = 'Miss';
    if (landed.id === pick) {
      mult = landed.hitMult;
      status = 'JACKPOT HIT';
    } else if (landed.id === 'refund') {
      mult = landed.refundMult;
      status = 'Partial Refund';
    }
    const payout = Math.round(bet * mult);
    return {
      payout,
      net: payout - bet,
      won: payout > bet,
      outcome: `Wheel landed on ${landed.label} — ${status}`,
      details: { landed, mult },
    };
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-wof');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      const r = this.play(bet, { segmentId: 'gold' }, rng);
      totalBet += bet;
      totalPayout += r.payout;
      const landed = r.details.landed;
      const expected = landed.id === 'gold' ? Math.round(bet * landed.hitMult)
        : (landed.id === 'refund' ? Math.round(bet * landed.refundMult) : 0);
      if (r.payout !== expected) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.WHEEL_OF_FORTUNE.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

// ---------------------------------------------------------------------------
// 3. DUCK RACE
// ---------------------------------------------------------------------------
export const DuckRaceGame = {
  id: 'duck_race',
  name: CONFIG.GAMES.DUCK_RACE.name,

  play(bet, action, rng) {
    const cfg = CONFIG.GAMES.DUCK_RACE;
    const pick = Number(action.duckId ?? 0);
    // Simulate fair race finish times for all 4 ducks
    const times = cfg.ducks.map((d) => ({ id: d.id, name: d.name, time: 2.2 + rng.next() * 1.4 }));
    times.sort((a, b) => a.time - b.time);
    const winner = times[0];
    const won = winner.id === pick;
    const payout = won ? Math.round(bet * cfg.winMultiplier) : 0;
    return {
      payout,
      net: payout - bet,
      won,
      outcome: `${winner.name} won the race!`,
      details: { winner, finishOrder: times },
    };
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-ducks');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      const pick = i % 4;
      const r = this.play(bet, { duckId: pick }, rng);
      totalBet += bet;
      totalPayout += r.payout;
      const expected = r.details.winner.id === pick ? Math.round(bet * CONFIG.GAMES.DUCK_RACE.winMultiplier) : 0;
      if (r.payout !== expected) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.DUCK_RACE.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

// ---------------------------------------------------------------------------
// 4. BLACKJACK (Interactive state machine + self-test)
// ---------------------------------------------------------------------------
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠', '♥', '♦', '♣'];

function drawCard(rng) {
  const rank = RANKS[rng.int(0, 12)];
  const suit = SUITS[rng.int(0, 3)];
  return { rank, suit, label: `${rank}${suit}` };
}

function handValue(cards) {
  let total = 0, aces = 0;
  for (const c of cards) {
    if (c.rank === 'A') { total += 11; aces++; }
    else if (['K', 'Q', 'J'].includes(c.rank)) total += 10;
    else total += Number(c.rank);
  }
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return { total, soft: aces > 0 };
}

export const BlackjackGame = {
  id: 'blackjack',
  name: CONFIG.GAMES.BLACKJACK.name,

  handValue,

  startHand(bet, rng) {
    const player = [drawCard(rng), drawCard(rng)];
    const dealer = [drawCard(rng), drawCard(rng)];
    const pv = handValue(player).total;
    const dv = handValue(dealer).total;
    const state = { bet, player, dealer, done: false, doubled: false, result: null };
    if (pv === 21 || dv === 21) {
      return this.finish(state, rng, true);
    }
    return state;
  },

  hit(state, rng) {
    if (state.done) return state;
    state.player.push(drawCard(rng));
    if (handValue(state.player).total >= 21) {
      return this.finish(state, rng, false);
    }
    return state;
  },

  double(state, rng) {
    if (state.done || state.player.length !== 2) return state;
    state.bet *= 2;
    state.doubled = true;
    state.player.push(drawCard(rng));
    return this.finish(state, rng, false);
  },

  stand(state, rng) {
    if (state.done) return state;
    return this.finish(state, rng, false);
  },

  finish(state, rng, isNaturalCheck) {
    const cfg = CONFIG.GAMES.BLACKJACK;
    state.done = true;
    const pv = handValue(state.player).total;
    if (pv > 21) {
      state.result = { payout: 0, net: -state.bet, won: false, outcome: `Bust (${pv})!` };
      return state;
    }

    const playerBJ = isNaturalCheck && state.player.length === 2 && pv === 21;
    const dealerBJ = isNaturalCheck && state.dealer.length === 2 && handValue(state.dealer).total === 21;

    if (playerBJ && !dealerBJ) {
      const payout = Math.round(state.bet * cfg.blackjackMultiplier);
      state.result = { payout, net: payout - state.bet, won: true, outcome: 'BLACKJACK! (3:2)' };
      return state;
    }
    if (dealerBJ && !playerBJ) {
      state.result = { payout: 0, net: -state.bet, won: false, outcome: 'Dealer Blackjack!' };
      return state;
    }
    if (playerBJ && dealerBJ) {
      state.result = { payout: state.bet, net: 0, won: false, outcome: 'Push (Both Blackjack)' };
      return state;
    }

    // Dealer draws to 17 (stands on soft 17)
    while (handValue(state.dealer).total < 17) {
      state.dealer.push(drawCard(rng));
    }
    const dv = handValue(state.dealer).total;
    if (dv > 21 || pv > dv) {
      const payout = Math.round(state.bet * cfg.winMultiplier);
      state.result = { payout, net: payout - state.bet, won: true, outcome: dv > 21 ? `Dealer Busts (${dv})! You Win!` : `You Win (${pv} vs ${dv})!` };
    } else if (pv === dv) {
      const payout = Math.round(state.bet * cfg.pushMultiplier);
      state.result = { payout, net: 0, won: false, outcome: `Push (${pv} vs ${dv})` };
    } else {
      state.result = { payout: 0, net: -state.bet, won: false, outcome: `Dealer Wins (${dv} vs ${pv})` };
    }
    return state;
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-blackjack');
    const baseBet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      let st = this.startHand(baseBet, rng);
      const upVal = handValue([st.dealer[0]]).total;
      // Simplified basic strategy for verification
      while (!st.done) {
        const hv = handValue(st.player);
        if (st.player.length === 2 && !hv.soft && (hv.total === 11 || (hv.total === 10 && upVal <= 9))) {
          st = this.double(st, rng);
        } else if (hv.total < 17 && (hv.total < 12 || upVal >= 7)) {
          st = this.hit(st, rng);
        } else {
          st = this.stand(st, rng);
        }
      }
      totalBet += st.bet;
      totalPayout += st.result.payout;
      if (st.result.payout < 0) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.BLACKJACK.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

// ---------------------------------------------------------------------------
// 5. EGYPTIAN SLOTS
// ---------------------------------------------------------------------------
export const SlotsGame = {
  id: 'slots',
  name: CONFIG.GAMES.SLOTS.name,

  spinReel(rng) {
    const syms = CONFIG.GAMES.SLOTS.symbols;
    const totalW = syms.reduce((s, x) => s + x.weight, 0);
    let roll = rng.next() * totalW;
    for (const sym of syms) {
      roll -= sym.weight;
      if (roll <= 0) return sym;
    }
    return syms[syms.length - 1];
  },

  play(bet, _action, rng) {
    const reels = [this.spinReel(rng), this.spinReel(rng), this.spinReel(rng)];
    let mult = 0;
    let label = 'No Match';
    if (reels[0].id === reels[1].id && reels[1].id === reels[2].id) {
      mult = reels[0].threeMult;
      label = `3× ${reels[0].name} (${mult}x!)`;
    } else if (reels[0].id === reels[1].id || reels[1].id === reels[2].id || reels[0].id === reels[2].id) {
      const matched = reels[0].id === reels[1].id ? reels[0] : (reels[1].id === reels[2].id ? reels[1] : reels[0]);
      mult = matched.twoMult;
      label = `2× ${matched.name} (${mult}x)`;
    }
    const payout = Math.round(bet * mult);
    return {
      payout,
      net: payout - bet,
      won: payout > bet,
      outcome: `${reels.map(r => r.icon).join(' ')} — ${label}`,
      details: { reels, mult },
    };
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-slots');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      const r = this.play(bet, {}, rng);
      totalBet += bet;
      totalPayout += r.payout;
      if (r.payout !== Math.round(bet * r.details.mult)) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.SLOTS.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

// ---------------------------------------------------------------------------
// 6. STREET CRAPS
// ---------------------------------------------------------------------------
export const StreetCrapsGame = {
  id: 'street_craps',
  name: CONFIG.GAMES.STREET_CRAPS.name,

  rollDice(rng) {
    const d1 = rng.int(1, 6);
    const d2 = rng.int(1, 6);
    return { d1, d2, sum: d1 + d2 };
  },

  play(bet, _action, rng) {
    const cfg = CONFIG.GAMES.STREET_CRAPS;
    const rolls = [];
    const first = this.rollDice(rng);
    rolls.push(first);

    if (cfg.comeOutWin.includes(first.sum)) {
      const payout = Math.round(bet * cfg.winMultiplier);
      return { payout, net: payout - bet, won: true, outcome: `Come-out ${first.sum}! Instant Win!`, details: { rolls, point: null } };
    }
    if (cfg.comeOutLose.includes(first.sum)) {
      return { payout: 0, net: -bet, won: false, outcome: `Come-out ${first.sum} — Craps Out!`, details: { rolls, point: null } };
    }
    if (cfg.comeOutRefund.includes(first.sum)) {
      const payout = Math.round(bet * cfg.pushMultiplier);
      return { payout, net: 0, won: false, outcome: `Come-out ${first.sum} — Bet Refunded!`, details: { rolls, point: null } };
    }

    const point = first.sum;
    while (true) {
      const r = this.rollDice(rng);
      rolls.push(r);
      if (r.sum === point) {
        const payout = Math.round(bet * cfg.winMultiplier);
        return { payout, net: payout - bet, won: true, outcome: `Point ${point} hit in ${rolls.length} rolls!`, details: { rolls, point } };
      }
      if (r.sum === 7) {
        return { payout: 0, net: -bet, won: false, outcome: `Rolled 7 before Point ${point} — Seven Out!`, details: { rolls, point } };
      }
    }
  },

  selfTest(rounds = CONFIG.GAMES.SELF_TEST_ROUNDS) {
    const rng = new SeededRNG('selftest-craps');
    const bet = 100;
    let totalBet = 0, totalPayout = 0, payoutErrors = 0;
    for (let i = 0; i < rounds; i++) {
      const r = this.play(bet, {}, rng);
      totalBet += bet;
      totalPayout += r.payout;
      const valid = [0, Math.round(bet * CONFIG.GAMES.STREET_CRAPS.pushMultiplier), Math.round(bet * CONFIG.GAMES.STREET_CRAPS.winMultiplier)];
      if (!valid.includes(r.payout)) payoutErrors++;
    }
    const rtp = totalPayout / totalBet;
    const [lo, hi] = CONFIG.GAMES.STREET_CRAPS.rtpRange;
    return { id: this.id, name: this.name, rounds, rtp, range: [lo, hi], payoutErrors, pass: payoutErrors === 0 && rtp >= lo && rtp <= hi };
  },
};

export const FLOOR1_GAMES = {
  roulette: RouletteGame,
  wheel_of_fortune: WheelOfFortuneGame,
  duck_race: DuckRaceGame,
  blackjack: BlackjackGame,
  slots: SlotsGame,
  street_craps: StreetCrapsGame,
};
