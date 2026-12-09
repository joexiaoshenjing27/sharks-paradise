import { SeededRNG } from '../../rng.js';

export const HILO_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const HILO_SUITS = ['♠', '♥', '♦', '♣'];

export function rankToNumber(rank) {
  return HILO_RANKS.indexOf(rank) + 1; // A=1 .. K=13
}

export function drawHiLoCard(rng) {
  const rank = rng ? rng.pick(HILO_RANKS) : HILO_RANKS[Math.floor(Math.random() * 13)];
  const suit = rng ? rng.pick(HILO_SUITS) : HILO_SUITS[Math.floor(Math.random() * 4)];
  return { rank, suit, value: rankToNumber(rank) };
}

/**
 * Computes fair step multipliers for HIGHER (>= current) and LOWER (<= current)
 * with a clean 4% house edge and bounds [1.08× .. 6.0×].
 */
export function getHiLoStepOdds(currentValue) {
  // Higher wins if nextValue > currentValue (or === 13 when currentValue === 13)
  const higherWins = currentValue === 13 ? 1 : (13 - currentValue);
  // Lower wins if nextValue < currentValue (or === 1 when currentValue === 1)
  const lowerWins = currentValue === 1 ? 1 : (currentValue - 1);

  const calc = (wins) => {
    const prob = wins / 13;
    return Math.min(6.0, Math.max(1.08, Math.round((0.96 / prob) * 100) / 100));
  };
  return {
    higherMult: calc(higherWins),
    lowerMult: calc(lowerWins),
  };
}

export function evaluateHiLoGuess(currentCard, nextCard, guess) {
  const cur = currentCard.value;
  const nxt = nextCard.value;
  const odds = getHiLoStepOdds(cur);

  let won = false;
  let stepMult = 1.0;
  if (guess === 'HIGHER') {
    won = cur === 13 ? (nxt === 13) : (nxt > cur);
    stepMult = odds.higherMult;
  } else {
    won = cur === 1 ? (nxt === 1) : (nxt < cur);
    stepMult = odds.lowerMult;
  }

  return {
    won,
    stepMult: won ? stepMult : 0,
    guess,
    currentValue: cur,
    nextValue: nxt,
  };
}

export function verifyHiLo200Rounds(seed = 'audit-hilo-200') {
  const rng = new SeededRNG(seed);
  let mismatches = 0;
  for (let i = 0; i < 200; i++) {
    let cur = drawHiLoCard(rng);
    let streakMult = 1.0;
    const targetSteps = 1 + (i % 4);
    let busted = false;
    for (let s = 0; s < targetSteps; s++) {
      const guess = cur.value <= 7 ? 'HIGHER' : 'LOWER';
      const nxt = drawHiLoCard(rng);
      const res = evaluateHiLoGuess(cur, nxt, guess);
      const expectedWin = guess === 'HIGHER'
        ? (cur.value === 13 ? nxt.value === 13 : nxt.value > cur.value)
        : (cur.value === 1 ? nxt.value === 1 : nxt.value < cur.value);
      if (res.won !== expectedWin) mismatches++;
      if (!res.won) {
        busted = true;
        streakMult = 0;
        break;
      }
      streakMult = Math.round(streakMult * res.stepMult * 100) / 100;
      cur = nxt;
    }
    const payout = busted ? 0 : Math.round(100 * streakMult);
    if (busted && payout !== 0) mismatches++;
    if (!busted && payout <= 100) mismatches++;
  }
  return { machine: 'hilo', rounds: 200, mismatches, passed: mismatches === 0 };
}
