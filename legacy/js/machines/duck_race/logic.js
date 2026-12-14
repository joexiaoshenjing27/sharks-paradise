import { SeededRNG } from '../../rng.js';

export const DUCK_LANES = [
  { id: 0, en: 'GOLD DUCK',    zh: '金牌鸭', hex: 0xfacc15, css: '#facc15', text: '#0f172a' },
  { id: 1, en: 'CRIMSON DUCK', zh: '红莲鸭', hex: 0xef4444, css: '#ef4444', text: '#f8fafc' },
  { id: 2, en: 'COBALT DUCK',  zh: '蓝电鸭', hex: 0x3b82f6, css: '#3b82f6', text: '#f8fafc' },
  { id: 3, en: 'EMERALD DUCK', zh: '翡翠鸭', hex: 0x22c55e, css: '#22c55e', text: '#0f172a' },
];

export const DUCK_RACE_PAYOUT_MULT = 3.6;

/**
 * Generates a deterministic 4-duck race plan where `winnerIndex` is mathematically
 * guaranteed to cross the finish line (progress >= 1.0) strictly first.
 */
export function resolveDuckRace(wager, pickedLane, rng) {
  const winnerIndex = rng ? rng.int(0, 3) : Math.floor(Math.random() * 4);
  const raceDuration = 4.2; // seconds for winner to hit progress = 1.0

  // Assign distinct finish times: winner at 4.20s, others strictly later (4.38s .. 5.15s)
  const others = [0, 1, 2, 3].filter((i) => i !== winnerIndex);
  const shuffledOthers = rng ? rng.shuffle(others) : others;
  const finishTimes = new Array(4).fill(0);
  finishTimes[winnerIndex] = raceDuration;
  shuffledOthers.forEach((laneIdx, rank) => {
    const gap = 0.22 + rank * 0.24 + (rng ? rng.range(0, 0.14) : 0.05);
    finishTimes[laneIdx] = raceDuration + gap;
  });

  // Per-duck sinusoidal surge wave (zero at t=0 and t=finishTime so finish order is exact)
  const profiles = finishTimes.map((ft, idx) => ({
    lane: idx,
    finishTime: ft,
    phase: rng ? rng.range(0, Math.PI * 2) : idx * 1.3,
    freq: rng ? rng.range(1.4, 2.3) : 1.8,
    amp: rng ? rng.range(0.035, 0.075) : 0.05,
  }));

  const won = pickedLane === winnerIndex;
  const payout = won ? Math.round(wager * DUCK_RACE_PAYOUT_MULT) : 0;

  return {
    winnerIndex,
    pickedLane,
    raceDuration,
    profiles,
    mult: won ? DUCK_RACE_PAYOUT_MULT : 0,
    payout,
    won,
  };
}

/**
 * Evaluates normalized track progress [0..1+] for a duck at elapsed race time `t`.
 * At t = profile.finishTime, progress is identically 1.0.
 */
export function evaluateDuckProgress(profile, t) {
  if (t <= 0) return 0;
  const u = Math.min(1.08, t / profile.finishTime);
  if (u >= 1.0) return 1.0 + (u - 1.0) * 0.35;
  // Envelope vanishes at u=0 and u=1 so arrival time is exact
  const env = Math.sin(u * Math.PI);
  const surge = Math.sin(u * Math.PI * profile.freq + profile.phase) * profile.amp * env;
  return Math.max(0, Math.min(0.998, u + surge));
}

/**
 * Pure simulation checking which duck physically reaches progress >= 1.0 first.
 */
export function simulateVisualWinner(plan) {
  const dt = 0.01;
  for (let t = 0; t <= 6.5; t += dt) {
    let bestLane = -1;
    let bestProg = -1;
    for (let i = 0; i < 4; i++) {
      const p = evaluateDuckProgress(plan.profiles[i], t);
      if (p >= 1.0 && p > bestProg) {
        bestProg = p;
        bestLane = i;
      }
    }
    if (bestLane !== -1) return bestLane;
  }
  return -1;
}

export function verifyDuckRace200Rounds(seed = 'audit-duck-race-200') {
  const rng = new SeededRNG(seed);
  let mismatches = 0;
  for (let i = 0; i < 200; i++) {
    const plan = resolveDuckRace(50, i % 4, rng);
    const visualWinner = simulateVisualWinner(plan);
    if (visualWinner !== plan.winnerIndex) mismatches++;
  }
  return { machine: 'duck_race', rounds: 200, mismatches, passed: mismatches === 0 };
}
