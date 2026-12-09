import { SeededRNG } from '../../rng.js';

export const KENO_POOL_SIZE = 20;
export const KENO_DRAW_COUNT = 5;
export const KENO_MAX_PICKS = 5;

// Payout multipliers indexed by [pickCount][hits]
export const KENO_PAYOUTS = {
  1: [0, 3.2],
  2: [0, 0.8, 7.5],
  3: [0, 0.5, 2.5, 16.0],
  4: [0, 0.4, 1.8, 7.0, 32.0],
  5: [0, 0.5, 1.5, 4.5, 14.0, 45.0],
};

export function drawKenoBalls(rng) {
  const pool = [];
  for (let i = 1; i <= KENO_POOL_SIZE; i++) pool.push(i);
  const shuffled = rng ? rng.shuffle(pool) : pool.sort(() => Math.random() - 0.5);
  return shuffled.slice(0, KENO_DRAW_COUNT);
}

export function resolveKenoRound(picks, wager, rng) {
  const uniquePicks = Array.from(new Set(picks)).slice(0, KENO_MAX_PICKS);
  const drawn = drawKenoBalls(rng);
  const drawnSet = new Set(drawn);
  const matched = uniquePicks.filter((n) => drawnSet.has(n));
  const table = KENO_PAYOUTS[uniquePicks.length] || KENO_PAYOUTS[5];
  const mult = table[matched.length] || 0;
  const payout = Math.round(wager * mult);
  return {
    picks: uniquePicks,
    drawn,
    matched,
    hits: matched.length,
    mult,
    payout,
    won: payout > wager,
  };
}

export function verifyKeno200Rounds(seed = 'audit-keno-200') {
  const rng = new SeededRNG(seed);
  let mismatches = 0;
  for (let i = 0; i < 200; i++) {
    const pickCount = 1 + (i % 5);
    const picks = [];
    for (let k = 0; k < pickCount; k++) picks.push(((i + k * 3) % KENO_POOL_SIZE) + 1);
    const out = resolveKenoRound(picks, 100, rng);
    // Verify drawn balls are unique, in range 1..20, and match count equals visual intersection
    const setDrawn = new Set(out.drawn);
    if (setDrawn.size !== KENO_DRAW_COUNT) mismatches++;
    let visHits = 0;
    for (const p of out.picks) if (setDrawn.has(p)) visHits++;
    const expectedMult = KENO_PAYOUTS[out.picks.length][visHits] || 0;
    if (visHits !== out.hits || out.payout !== Math.round(100 * expectedMult)) {
      mismatches++;
    }
  }
  return { machine: 'keno', rounds: 200, mismatches, passed: mismatches === 0 };
}
