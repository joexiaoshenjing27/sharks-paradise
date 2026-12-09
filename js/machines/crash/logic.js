import { SeededRNG } from '../../rng.js';

export const CRASH_GROWTH_RATE = 0.28; // mult(t) = exp(0.28 * t)
export const CRASH_MAX_MULT = 50.0;

/**
 * Generates a seeded Crash multiplier point using inverse-CDF house edge (3% instant crash).
 */
export function rollCrashPoint(rng) {
  const u = rng ? rng.next() : Math.random();
  if (u < 0.03) return 1.00;
  const raw = 0.97 / Math.max(0.001, 1 - u);
  return Math.min(CRASH_MAX_MULT, Math.max(1.01, Math.floor(raw * 100) / 100));
}

export function crashMultiplierAtTime(elapsedSec) {
  if (elapsedSec <= 0) return 1.00;
  return Math.min(CRASH_MAX_MULT, Math.floor(Math.exp(CRASH_GROWTH_RATE * elapsedSec) * 100) / 100);
}

export function crashTimeForMultiplier(mult) {
  if (mult <= 1.0) return 0;
  return Math.log(mult) / CRASH_GROWTH_RATE;
}

export function settleCrashOutcome(wager, crashPoint, cashOutMult) {
  if (cashOutMult !== null && cashOutMult > 0 && cashOutMult < crashPoint) {
    const payout = Math.round(wager * cashOutMult);
    return { crashed: false, cashOutMult, crashPoint, mult: cashOutMult, payout, won: payout > wager };
  }
  return { crashed: true, cashOutMult: null, crashPoint, mult: 0, payout: 0, won: false };
}

export function verifyCrash200Rounds(seed = 'audit-crash-200') {
  const rng = new SeededRNG(seed);
  let mismatches = 0;
  for (let i = 0; i < 200; i++) {
    const crashPoint = rollCrashPoint(rng);
    const crashT = crashTimeForMultiplier(crashPoint);
    // Test either cashing out before crash or holding past crash
    const tryCashOut = i % 2 === 0;
    const cashOutT = tryCashOut ? Math.max(0.05, crashT * 0.65) : crashT + 0.5;
    const liveAtCashOut = crashMultiplierAtTime(cashOutT);
    const actualCashOut = cashOutT < crashT ? liveAtCashOut : null;
    const out = settleCrashOutcome(100, crashPoint, actualCashOut);

    if (actualCashOut !== null && actualCashOut < crashPoint) {
      if (out.crashed || out.payout !== Math.round(100 * actualCashOut)) mismatches++;
    } else {
      if (!out.crashed || out.payout !== 0) mismatches++;
    }
  }
  return { machine: 'crash', rounds: 200, mismatches, passed: mismatches === 0 };
}
