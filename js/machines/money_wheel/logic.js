import { SeededRNG } from '../../rng.js';

export const MW_COLORS = [
  { id: 'green',  en: 'GREEN',  zh: '绿色', mult: 2.0,  hex: 0x16a34a, css: '#16a34a', text: '#f8fafc' },
  { id: 'blue',   en: 'BLUE',   zh: '蓝色', mult: 3.0,  hex: 0x2563eb, css: '#2563eb', text: '#f8fafc' },
  { id: 'purple', en: 'PURPLE', zh: '紫色', mult: 5.0,  hex: 0x9333ea, css: '#9333ea', text: '#f8fafc' },
  { id: 'gold',   en: 'GOLD',   zh: '金色', mult: 12.0, hex: 0xeab308, css: '#eab308', text: '#0f172a' },
];

// 24 balanced segments: 11 green (2×), 7 blue (3×), 4 purple (5×), 2 gold (12×)
const COLOR_ORDER = [
  'gold', 'green', 'blue', 'green', 'purple', 'green',
  'blue', 'green', 'blue', 'green', 'purple', 'green',
  'gold', 'green', 'blue', 'green', 'purple', 'green',
  'blue', 'green', 'blue', 'green', 'purple', 'blue',
];

export const MW_SEGMENTS = COLOR_ORDER.map((cid) => MW_COLORS.find((c) => c.id === cid));

export function resolveMoneyWheelSpin(wager, pickedColorId, rng) {
  const segmentIndex = rng ? rng.int(0, MW_SEGMENTS.length - 1) : Math.floor(Math.random() * MW_SEGMENTS.length);
  const seg = MW_SEGMENTS[segmentIndex];
  const won = seg.id === pickedColorId;
  const mult = won ? seg.mult : 0;
  const payout = won ? Math.round(wager * mult) : 0;
  return {
    segmentIndex,
    segment: seg,
    pickedColorId,
    mult,
    payout,
    won,
  };
}

export function targetMoneyWheelZForSegment(segmentIndex) {
  const step = (Math.PI * 2) / MW_SEGMENTS.length;
  return Math.PI / 2 + (segmentIndex + 0.5) * step;
}

export function moneyWheelSegmentFromZ(rotZ) {
  const twoPi = Math.PI * 2;
  const step = twoPi / MW_SEGMENTS.length;
  const rel = (((rotZ - Math.PI / 2) % twoPi) + twoPi) % twoPi;
  return Math.floor(rel / step) % MW_SEGMENTS.length;
}

export function verifyMoneyWheel200Rounds(seed = 'audit-money-wheel-200') {
  const rng = new SeededRNG(seed);
  let mismatches = 0;
  for (let i = 0; i < 200; i++) {
    const pick = MW_COLORS[i % MW_COLORS.length].id;
    const out = resolveMoneyWheelSpin(50, pick, rng);
    const revs = rng.int(4, 9);
    const finalZ = targetMoneyWheelZForSegment(out.segmentIndex) - revs * Math.PI * 2;
    const visIdx = moneyWheelSegmentFromZ(finalZ);
    if (visIdx !== out.segmentIndex || MW_SEGMENTS[visIdx].id !== out.segment.id) {
      mismatches++;
    }
  }
  return { machine: 'money_wheel', rounds: 200, mismatches, passed: mismatches === 0 };
}
