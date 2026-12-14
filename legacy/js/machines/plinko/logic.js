import { SeededRNG } from '../../rng.js';

export const PLINKO_ROWS = 8;

export const PLINKO_RISK_MODES = [
  { id: 'LOW',  en: 'LOW',  zh: '低风险', hex: 0x16a34a, mults: [4.0, 2.0, 1.3, 1.0, 0.7, 1.0, 1.3, 2.0, 4.0] },
  { id: 'MED',  en: 'MED',  zh: '中风险', hex: 0xd97706, mults: [10.0, 4.0, 2.0, 1.0, 0.4, 1.0, 2.0, 4.0, 10.0] },
  { id: 'HIGH', en: 'HIGH', zh: '高风险', hex: 0xdc2626, mults: [25.0, 8.0, 2.5, 0.5, 0.2, 0.5, 2.5, 8.0, 25.0] },
];

export function getPlinkoMode(riskId) {
  return PLINKO_RISK_MODES.find((m) => m.id === riskId) || PLINKO_RISK_MODES[1];
}

/**
 * Generates an 8-row binary left/right peg path where each step is -1 (left) or +1 (right).
 * The final bin index (0..8) is identically the count of +1 steps.
 */
export function resolvePlinkoDrop(wager, riskId, rng) {
  const mode = getPlinkoMode(riskId);
  const path = [];
  let binIndex = 0;
  for (let r = 0; r < PLINKO_ROWS; r++) {
    const dir = (rng ? rng.next() : Math.random()) < 0.5 ? -1 : 1;
    path.push(dir);
    if (dir === 1) binIndex++;
  }
  const mult = mode.mults[binIndex];
  const payout = Math.round(wager * mult);
  return {
    riskId: mode.id,
    path,
    binIndex,
    mult,
    payout,
    won: payout > wager,
  };
}

/**
 * Pure geometric verification: tracks normalized horizontal position starting at 0,
 * stepping ±0.5 per row across 8 rows -> maps [-4..+4] cleanly to bin index [0..8].
 */
export function binIndexFromPath(path) {
  let x = 0;
  for (const dir of path) x += dir * 0.5;
  return Math.round(x + path.length * 0.5);
}

export function verifyPlinko200Rounds(seed = 'audit-plinko-200') {
  const rng = new SeededRNG(seed);
  let mismatches = 0;
  const risks = ['LOW', 'MED', 'HIGH'];
  for (let i = 0; i < 200; i++) {
    const out = resolvePlinkoDrop(100, risks[i % 3], rng);
    const visualBin = binIndexFromPath(out.path);
    const mode = getPlinkoMode(out.riskId);
    if (visualBin !== out.binIndex || mode.mults[visualBin] !== out.mult) {
      mismatches++;
    }
  }
  return { machine: 'plinko', rounds: 200, mismatches, passed: mismatches === 0 };
}
