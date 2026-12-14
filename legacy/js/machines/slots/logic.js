import { SeededRNG } from '../../rng.js';

export const SLOT_SYMBOLS = [
  { id: 'eye',    en: 'EYE',    zh: '法老之眼', icon: '👁', color: '#facc15', bg: '#1e1b4b', pay3: 15.0, pay2: 2.0 },
  { id: 'ankh',   en: 'ANKH',   zh: '生命之符', icon: '☥', color: '#f59e0b', bg: '#3b0764', pay3: 8.0,  pay2: 1.5 },
  { id: 'beetle', en: 'SCARAB', zh: '圣甲虫',   icon: '🪲', color: '#4ade80', bg: '#064e3b', pay3: 5.0,  pay2: 1.2 },
  { id: 'lotus',  en: 'LOTUS',  zh: '蓝莲花',   icon: '🪷', color: '#38bdf8', bg: '#0c4a6e', pay3: 3.0,  pay2: 1.0 },
];

// 8 stops evenly spaced around each 3D cylinder reel
export const SLOTS_REEL_STOPS = [
  SLOT_SYMBOLS[0],
  SLOT_SYMBOLS[1],
  SLOT_SYMBOLS[2],
  SLOT_SYMBOLS[3],
  SLOT_SYMBOLS[0],
  SLOT_SYMBOLS[1],
  SLOT_SYMBOLS[2],
  SLOT_SYMBOLS[3],
];

export function resolveSlotsSpin(wager, rng) {
  const pickStop = () => (rng ? rng.int(0, SLOTS_REEL_STOPS.length - 1) : Math.floor(Math.random() * SLOTS_REEL_STOPS.length));
  const stops = [pickStop(), pickStop(), pickStop()];
  const syms = stops.map((i) => SLOTS_REEL_STOPS[i]);

  let mult = 0;
  let matchType = 'none';
  if (syms[0].id === syms[1].id && syms[1].id === syms[2].id) {
    mult = syms[0].pay3;
    matchType = 'triple';
  } else if (syms[0].id === syms[1].id) {
    mult = syms[0].pay2;
    matchType = 'pair';
  } else if (syms[1].id === syms[2].id) {
    mult = syms[1].pay2;
    matchType = 'pair';
  } else if (syms[0].id === syms[2].id) {
    mult = syms[0].pay2;
    matchType = 'pair';
  }

  const payout = Math.round(wager * mult);
  return {
    stops,
    symbols: syms,
    mult,
    payout,
    won: payout > wager,
    matchType,
    hasSuspense: syms[0].id === syms[1].id,
  };
}

/**
 * Stop `k` (0..7) is centered at cylinder angle θ_k = ((k + 0.5) / 8) * 2π.
 * Because cylinder geometry is rotated by rotateZ(π/2), vertex angle θ faces +Z
 * when reel.rotation.x ≡ θ (mod 2π).
 */
export function targetReelXForStop(stopIndex) {
  const step = (Math.PI * 2) / SLOTS_REEL_STOPS.length;
  return (stopIndex + 0.5) * step;
}

export function stopIndexFromReelX(rotX) {
  const twoPi = Math.PI * 2;
  const step = twoPi / SLOTS_REEL_STOPS.length;
  const norm = (((rotX % twoPi) + twoPi) % twoPi);
  return Math.floor(norm / step) % SLOTS_REEL_STOPS.length;
}

export function verifySlots200Rounds(seed = 'audit-slots-200') {
  const rng = new SeededRNG(seed);
  let mismatches = 0;
  for (let i = 0; i < 200; i++) {
    const out = resolveSlotsSpin(50, rng);
    for (let r = 0; r < 3; r++) {
      const revs = rng.int(4, 10);
      const finalX = targetReelXForStop(out.stops[r]) + revs * Math.PI * 2;
      const visualStop = stopIndexFromReelX(finalX);
      if (visualStop !== out.stops[r] || SLOTS_REEL_STOPS[visualStop].id !== out.symbols[r].id) {
        mismatches++;
      }
    }
  }
  return { machine: 'slots', rounds: 200, mismatches, passed: mismatches === 0 };
}
