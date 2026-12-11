import { CONFIG } from '../../config.js';
import { SeededRNG } from '../../rng.js';

export const HILO_MIN_DIAL = CONFIG.GAMES.HILO.minDial ?? 5;
export const HILO_MAX_DIAL = CONFIG.GAMES.HILO.maxDial ?? 95;
export const HILO_DEFAULT_DIAL = 50;
export const HILO_HOUSE_EDGE = CONFIG.GAMES.HILO.houseEdge ?? 0.03;

export function clampHiLoDial(dial) {
  const n = Number(dial);
  if (!Number.isFinite(n)) return HILO_DEFAULT_DIAL;
  return Math.max(HILO_MIN_DIAL, Math.min(HILO_MAX_DIAL, Math.round(n)));
}

/**
 * Computes exact win probabilities & payout multipliers for the straight-line Hi-Lo bar.
 * Default dial = 50 -> Low 50% (1.94×) : High 50% (1.94×) with 3% house edge (97% RTP).
 * Dragging the disc scales Low/High ratios and inversely scales each side's multiplier.
 */
export function getHiLoOdds(dial = HILO_DEFAULT_DIAL) {
  const d = clampHiLoDial(dial);
  const lowChance = d;
  const highChance = 100 - d;
  const rtp = 1 - HILO_HOUSE_EDGE;
  const lowMult = Number((rtp / (lowChance / 100)).toFixed(2));
  const highMult = Number((rtp / (highChance / 100)).toFixed(2));
  return {
    dial: d,
    lowChance,
    highChance,
    lowMult,
    highMult,
  };
}

/**
 * Resolves a single Hi-Lo slider roll on [0.00, 100.00).
 * - side === 'low'  wins when roll < dial
 * - side === 'high' wins when roll > dial
 */
export function resolveHiLoRoll(wager, dial = HILO_DEFAULT_DIAL, side = 'high', rng = null) {
  const d = clampHiLoDial(dial);
  const chosenSide = side === 'low' ? 'low' : 'high';
  const raw = (rng ? rng.next() : Math.random()) * 100;
  const roll = Number(Math.min(99.99, Math.max(0, raw)).toFixed(2));
  const odds = getHiLoOdds(d);
  const won = chosenSide === 'high' ? (roll > d) : (roll < d);
  const activeMult = chosenSide === 'high' ? odds.highMult : odds.lowMult;
  const payout = won ? Math.round(wager * activeMult) : 0;

  return {
    dial: d,
    side: chosenSide,
    roll,
    won,
    mult: won ? activeMult : 0,
    activeMult,
    payout,
    odds,
  };
}

export function verifyHiLo200Rounds(seed = 'audit-hilo-200') {
  const rng = new SeededRNG(seed);
  let mismatches = 0;
  const testDials = [5, 20, 35, 50, 65, 80, 95];

  for (let i = 0; i < 200; i++) {
    const dial = testDials[i % testDials.length];
    const side = i % 2 === 0 ? 'high' : 'low';
    const wager = 100;
    const res = resolveHiLoRoll(wager, dial, side, rng);
    const odds = getHiLoOdds(dial);
    const expectedWin = side === 'high' ? (res.roll > dial) : (res.roll < dial);
    const expectedMult = side === 'high' ? odds.highMult : odds.lowMult;
    const expectedPayout = expectedWin ? Math.round(wager * expectedMult) : 0;

    if (res.won !== expectedWin) mismatches++;
    if (res.payout !== expectedPayout) mismatches++;
    if (res.won && res.mult !== expectedMult) mismatches++;
    if (!res.won && res.mult !== 0) mismatches++;
    if (odds.lowChance + odds.highChance !== 100) mismatches++;
  }

  return { machine: 'hilo', rounds: 200, mismatches, passed: mismatches === 0 };
}
