import { SeededRNG } from '../../rng.js';

export const ROULETTE_WHEEL = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

export const ROULETTE_RED = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export function getRouletteColor(num) {
  if (num === 0) return 'green';
  return ROULETTE_RED.has(num) ? 'red' : 'black';
}

export function isSpotWinner(spotId, num) {
  if (spotId.startsWith('num:')) {
    return Number(spotId.slice(4)) === num;
  }
  if (num === 0) return false;
  switch (spotId) {
    case 'red':    return ROULETTE_RED.has(num);
    case 'black':  return !ROULETTE_RED.has(num);
    case 'even':   return num % 2 === 0;
    case 'odd':    return num % 2 === 1;
    case 'low':    return num >= 1 && num <= 18;
    case 'high':   return num >= 19 && num <= 36;
    case 'dozen1': return num >= 1 && num <= 12;
    case 'dozen2': return num >= 13 && num <= 24;
    case 'dozen3': return num >= 25 && num <= 36;
    case 'col1':   return num % 3 === 1;
    case 'col2':   return num % 3 === 2;
    case 'col3':   return num % 3 === 0;
    default:       return false;
  }
}

export function getSpotMultiplier(spotId) {
  if (spotId.startsWith('num:')) return 36;
  if (spotId.startsWith('dozen') || spotId.startsWith('col')) return 3;
  return 2;
}

/**
 * Pure seeded roulette outcome resolver.
 * @param {Map<string, number>|Object} bets - map of spotId -> wager amount
 * @param {SeededRNG} rng
 */
export function resolveRouletteSpin(bets, rng) {
  const pocketIndex = rng ? rng.int(0, ROULETTE_WHEEL.length - 1) : Math.floor(Math.random() * ROULETTE_WHEEL.length);
  const number = ROULETTE_WHEEL[pocketIndex];
  const color = getRouletteColor(number);

  const entries = bets instanceof Map ? Array.from(bets.entries()) : Object.entries(bets || {});
  let totalBet = 0;
  let payout = 0;
  const winningSpotIds = [];
  const losingSpotIds = [];

  for (const [spotId, amount] of entries) {
    if (!amount || amount <= 0) continue;
    totalBet += amount;
    if (isSpotWinner(spotId, number)) {
      payout += Math.round(amount * getSpotMultiplier(spotId));
      winningSpotIds.push(spotId);
    } else {
      losingSpotIds.push(spotId);
    }
  }

  return {
    pocketIndex,
    number,
    color,
    totalBet,
    payout,
    won: payout > totalBet,
    mult: totalBet > 0 ? payout / totalBet : 0,
    winningSpotIds,
    losingSpotIds,
  };
}

/**
 * Computes the local angle of pocket index `i` on the rotor.
 * Pocket i is centered at angle = (i / 37) * 2π in rotor local space (around +Y).
 */
export function pocketLocalAngle(pocketIndex) {
  return (pocketIndex / ROULETTE_WHEEL.length) * Math.PI * 2;
}

/**
 * Computes the exact target ball world angle (around bowl center) to rest cleanly
 * inside `pocketIndex` when the rotor has rotation.y = `wheelRotY`.
 * Because Three.js rotation.y rotates local (cos θ, 0, sin θ) to
 * world angle = θ - wheelRotY (right-hand Y-up rule: x' = x cos r + z sin r, z' = -x sin r + z cos r),
 * local angle θ maps to world angle (θ - wheelRotY).
 */
export function targetBallAngleForPocket(pocketIndex, wheelRotY) {
  return pocketLocalAngle(pocketIndex) - wheelRotY;
}

/**
 * Inverse check: given final wheelRotY and final ballAngle in bowl coordinates,
 * returns the pocket index the ball is visually sitting inside.
 */
export function pocketIndexFromVisualAngles(wheelRotY, ballAngle) {
  const twoPi = Math.PI * 2;
  const localAngle = (((ballAngle + wheelRotY) % twoPi) + twoPi) % twoPi;
  const step = twoPi / ROULETTE_WHEEL.length;
  return Math.round(localAngle / step) % ROULETTE_WHEEL.length;
}

/**
 * Automated 200-round visual-vs-logic consistency check.
 */
export function verifyRoulette200Rounds(seed = 'audit-roulette-200') {
  const rng = new SeededRNG(seed);
  let mismatches = 0;
  for (let i = 0; i < 200; i++) {
    const betSpot = i % 3 === 0 ? `num:${i % 37}` : (i % 2 === 0 ? 'red' : 'dozen2');
    const out = resolveRouletteSpin({ [betSpot]: 50 }, rng);
    const wheelRotY = rng.range(-25, 25);
    const finalBallAngle = targetBallAngleForPocket(out.pocketIndex, wheelRotY);
    const visualIndex = pocketIndexFromVisualAngles(wheelRotY, finalBallAngle);
    if (visualIndex !== out.pocketIndex || ROULETTE_WHEEL[visualIndex] !== out.number) {
      mismatches++;
    }
  }
  return { machine: 'roulette', rounds: 200, mismatches, passed: mismatches === 0 };
}
