import { SeededRNG } from '../../rng.js';

export const CRAPS_BETS = [
  { id: 'pass',      en: 'PASS LINE',  zh: '过线',   bg: '#15803d', hex: 0x16a34a },
  { id: 'dont_pass', en: "DON'T PASS", zh: '不过线', bg: '#7f1d1d', hex: 0x991b1b },
  { id: 'field',     en: 'FIELD',      zh: '场地',   bg: '#1d4ed8', hex: 0x2563eb },
  { id: 'seven',     en: 'ANY 7 (5×)', zh: '7点(5倍)', bg: '#b45309', hex: 0xd97706 },
];

export const CRAPS_POINT_NUMBERS = [4, 5, 6, 8, 9, 10];

/**
 * Exact (rx, rz) angles (with Euler order 'YXZ') that put pip 1..6 flat on +Y top face.
 * BoxGeometry face order: +X=3, -X=4, +Y=1, -Y=6, +Z=2, -Z=5.
 */
export const DIE_FACE_ROTATIONS = {
  1: { rx: 0,           rz: 0 },
  2: { rx: -Math.PI / 2, rz: 0 },
  3: { rx: 0,           rz: Math.PI / 2 },
  4: { rx: 0,           rz: -Math.PI / 2 },
  5: { rx: Math.PI / 2, rz: 0 },
  6: { rx: Math.PI,     rz: 0 },
};

/**
 * Inverse mathematical check: given (rx, rz) in 'YXZ' order, transforms all 6 local
 * face normals and returns the pip number whose normal has the highest +Y component.
 */
export function topPipFromEuler(rx, rz) {
  const faces = [
    { pip: 3, n: [1, 0, 0] },
    { pip: 4, n: [-1, 0, 0] },
    { pip: 1, n: [0, 1, 0] },
    { pip: 6, n: [0, -1, 0] },
    { pip: 2, n: [0, 0, 1] },
    { pip: 5, n: [0, 0, -1] },
  ];
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  let bestPip = 1;
  let bestY = -2;
  for (const f of faces) {
    // Apply Z then X (for 'YXZ', R = Ry * Rx * Rz; Ry does not change Y!)
    const x1 = f.n[0] * cz - f.n[1] * sz;
    const y1 = f.n[0] * sz + f.n[1] * cz;
    const z1 = f.n[2];
    const y2 = y1 * cx - z1 * sx;
    if (y2 > bestY) {
      bestY = y2;
      bestPip = f.pip;
    }
  }
  return bestPip;
}

export function rollTwoDice(rng) {
  const d1 = rng ? rng.int(1, 6) : (1 + Math.floor(Math.random() * 6));
  const d2 = rng ? rng.int(1, 6) : (1 + Math.floor(Math.random() * 6));
  return { d1, d2, sum: d1 + d2 };
}

/**
 * Resolves a single roll of Street Craps given betType and current point (null if come-out).
 * Returns { d1, d2, sum, status: 'WIN'|'LOSE'|'PUSH'|'POINT', nextPoint, mult, payout }
 */
export function resolveCrapsRoll(betType, wager, currentPoint, rng) {
  const { d1, d2, sum } = rollTwoDice(rng);

  if (betType === 'field') {
    let mult = 0;
    if (sum === 2 || sum === 12) mult = 3.0;
    else if (sum === 3 || sum === 4 || sum === 9 || sum === 10 || sum === 11) mult = 2.0;
    return {
      d1, d2, sum,
      status: mult > 0 ? 'WIN' : 'LOSE',
      nextPoint: null,
      mult,
      payout: Math.round(wager * mult),
      won: mult > 1,
    };
  }

  if (betType === 'seven') {
    const mult = sum === 7 ? 5.0 : 0;
    return {
      d1, d2, sum,
      status: mult > 0 ? 'WIN' : 'LOSE',
      nextPoint: null,
      mult,
      payout: Math.round(wager * mult),
      won: mult > 1,
    };
  }

  if (betType === 'pass') {
    if (currentPoint === null) {
      if (sum === 7 || sum === 11) {
        return { d1, d2, sum, status: 'WIN', nextPoint: null, mult: 2.0, payout: Math.round(wager * 2), won: true };
      }
      if (sum === 2 || sum === 3 || sum === 12) {
        return { d1, d2, sum, status: 'LOSE', nextPoint: null, mult: 0, payout: 0, won: false };
      }
      return { d1, d2, sum, status: 'POINT', nextPoint: sum, mult: 0, payout: 0, won: false };
    } else {
      if (sum === currentPoint) {
        return { d1, d2, sum, status: 'WIN', nextPoint: null, mult: 2.0, payout: Math.round(wager * 2), won: true };
      }
      if (sum === 7) {
        return { d1, d2, sum, status: 'LOSE', nextPoint: null, mult: 0, payout: 0, won: false };
      }
      return { d1, d2, sum, status: 'POINT', nextPoint: currentPoint, mult: 0, payout: 0, won: false };
    }
  }

  // dont_pass
  if (currentPoint === null) {
    if (sum === 2 || sum === 3) {
      return { d1, d2, sum, status: 'WIN', nextPoint: null, mult: 2.0, payout: Math.round(wager * 2), won: true };
    }
    if (sum === 12) {
      return { d1, d2, sum, status: 'PUSH', nextPoint: null, mult: 1.0, payout: wager, won: false };
    }
    if (sum === 7 || sum === 11) {
      return { d1, d2, sum, status: 'LOSE', nextPoint: null, mult: 0, payout: 0, won: false };
    }
    return { d1, d2, sum, status: 'POINT', nextPoint: sum, mult: 0, payout: 0, won: false };
  } else {
    if (sum === 7) {
      return { d1, d2, sum, status: 'WIN', nextPoint: null, mult: 2.0, payout: Math.round(wager * 2), won: true };
    }
    if (sum === currentPoint) {
      return { d1, d2, sum, status: 'LOSE', nextPoint: null, mult: 0, payout: 0, won: false };
    }
    return { d1, d2, sum, status: 'POINT', nextPoint: currentPoint, mult: 0, payout: 0, won: false };
  }
}

export function verifyCraps200Rounds(seed = 'audit-craps-200') {
  const rng = new SeededRNG(seed);
  let mismatches = 0;
  const types = ['pass', 'dont_pass', 'field', 'seven'];
  for (let i = 0; i < 200; i++) {
    const bt = types[i % types.length];
    let pt = null;
    let res = null;
    let guard = 0;
    do {
      res = resolveCrapsRoll(bt, 50, pt, rng);
      const r1 = DIE_FACE_ROTATIONS[res.d1];
      const r2 = DIE_FACE_ROTATIONS[res.d2];
      const v1 = topPipFromEuler(r1.rx, r1.rz);
      const v2 = topPipFromEuler(r2.rx, r2.rz);
      if (v1 !== res.d1 || v2 !== res.d2 || v1 + v2 !== res.sum) {
        mismatches++;
      }
      pt = res.nextPoint;
      guard++;
    } while (res.status === 'POINT' && guard < 40);
  }
  return { machine: 'street_craps', rounds: 200, mismatches, passed: mismatches === 0 };
}
