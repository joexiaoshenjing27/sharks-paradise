import { SeededRNG } from '../../rng.js';

export const PENGUIN_STEPS = [
  { step: 1, mult: 1.3,  surviveProb: 0.78 },
  { step: 2, mult: 1.8,  surviveProb: 0.74 },
  { step: 3, mult: 2.6,  surviveProb: 0.70 },
  { step: 4, mult: 4.0,  surviveProb: 0.65 },
  { step: 5, mult: 6.5,  surviveProb: 0.60 },
  { step: 6, mult: 12.0, surviveProb: 0.52 },
];

/**
 * Pre-rolls the maximum safe ice floe step (0..6) for this round using seeded RNG.
 * Stepping onto `step <= maxSafeSteps` succeeds; stepping onto `maxSafeSteps + 1` cracks the ice.
 */
export function rollPenguinCrossRun(rng) {
  let maxSafeSteps = 0;
  for (const s of PENGUIN_STEPS) {
    const r = rng ? rng.next() : Math.random();
    if (r < s.surviveProb) {
      maxSafeSteps = s.step;
    } else {
      break;
    }
  }
  return { maxSafeSteps };
}

export function evaluatePenguinStep(maxSafeSteps, targetStep, wager) {
  const safe = targetStep <= maxSafeSteps;
  const stepMeta = PENGUIN_STEPS[targetStep - 1];
  const mult = safe && stepMeta ? stepMeta.mult : 0;
  return {
    step: targetStep,
    safe,
    mult,
    currentValue: safe ? Math.round(wager * mult) : 0,
    reachedGoal: safe && targetStep >= PENGUIN_STEPS.length,
  };
}

export function verifyPenguinCross200Rounds(seed = 'audit-penguin-cross-200') {
  const rng = new SeededRNG(seed);
  let mismatches = 0;
  for (let i = 0; i < 200; i++) {
    const { maxSafeSteps } = rollPenguinCrossRun(rng);
    const desiredCashout = 1 + (i % 6);
    let currentStep = 0;
    let cracked = false;
    let payout = 0;
    while (currentStep < desiredCashout && !cracked) {
      currentStep++;
      const res = evaluatePenguinStep(maxSafeSteps, currentStep, 100);
      if (!res.safe) {
        cracked = true;
        payout = 0;
      } else {
        payout = res.currentValue;
      }
    }
    // Independent visual state check
    const expectedCracked = desiredCashout > maxSafeSteps;
    const expectedPayout = expectedCracked ? 0 : Math.round(100 * PENGUIN_STEPS[desiredCashout - 1].mult);
    if (cracked !== expectedCracked || payout !== expectedPayout) {
      mismatches++;
    }
  }
  return { machine: 'penguin_cross', rounds: 200, mismatches, passed: mismatches === 0 };
}
