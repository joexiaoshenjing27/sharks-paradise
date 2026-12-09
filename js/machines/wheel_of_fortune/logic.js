import { SeededRNG } from '../../rng.js';

export const WOF_SEGMENTS = [
  { id: '15x',   mult: 15.0, labelEn: '15×',   labelZh: '15倍', color: '#eab308', text: '#0f172a', tier: '15x' },
  { id: '0x',    mult: 0.0,  labelEn: '0×',    labelZh: '归零', color: '#1e293b', text: '#94a3b8', tier: '0x' },
  { id: '0.75x', mult: 0.75, labelEn: '0.75×', labelZh: '返还', color: '#0284c7', text: '#f8fafc', tier: '0.75x' },
  { id: '1.5x',  mult: 1.5,  labelEn: '1.5×',  labelZh: '1.5倍', color: '#16a34a', text: '#f8fafc', tier: '1.5x' },
  { id: '0x',    mult: 0.0,  labelEn: '0×',    labelZh: '归零', color: '#1e293b', text: '#94a3b8', tier: '0x' },
  { id: '2.5x',  mult: 2.5,  labelEn: '2.5×',  labelZh: '2.5倍', color: '#d97706', text: '#f8fafc', tier: '2.5x' },
  { id: '0.75x', mult: 0.75, labelEn: '0.75×', labelZh: '返还', color: '#0284c7', text: '#f8fafc', tier: '0.75x' },
  { id: '1.5x',  mult: 1.5,  labelEn: '1.5×',  labelZh: '1.5倍', color: '#16a34a', text: '#f8fafc', tier: '1.5x' },
  { id: '5x',    mult: 5.0,  labelEn: '5×',    labelZh: '5倍',  color: '#9333ea', text: '#f8fafc', tier: '5x' },
  { id: '0x',    mult: 0.0,  labelEn: '0×',    labelZh: '归零', color: '#1e293b', text: '#94a3b8', tier: '0x' },
  { id: '0.75x', mult: 0.75, labelEn: '0.75×', labelZh: '返还', color: '#0284c7', text: '#f8fafc', tier: '0.75x' },
  { id: '2.5x',  mult: 2.5,  labelEn: '2.5×',  labelZh: '2.5倍', color: '#d97706', text: '#f8fafc', tier: '2.5x' },
  { id: '1.5x',  mult: 1.5,  labelEn: '1.5×',  labelZh: '1.5倍', color: '#16a34a', text: '#f8fafc', tier: '1.5x' },
  { id: '0x',    mult: 0.0,  labelEn: '0×',    labelZh: '归零', color: '#1e293b', text: '#94a3b8', tier: '0x' },
  { id: '0.75x', mult: 0.75, labelEn: '0.75×', labelZh: '返还', color: '#0284c7', text: '#f8fafc', tier: '0.75x' },
  { id: '2.5x',  mult: 2.5,  labelEn: '2.5×',  labelZh: '2.5倍', color: '#d97706', text: '#f8fafc', tier: '2.5x' },
  { id: '0x',    mult: 0.0,  labelEn: '0×',    labelZh: '归零', color: '#1e293b', text: '#94a3b8', tier: '0x' },
  { id: '1.5x',  mult: 1.5,  labelEn: '1.5×',  labelZh: '1.5倍', color: '#16a34a', text: '#f8fafc', tier: '1.5x' },
  { id: '0.75x', mult: 0.75, labelEn: '0.75×', labelZh: '返还', color: '#0284c7', text: '#f8fafc', tier: '0.75x' },
  { id: '5x',    mult: 5.0,  labelEn: '5×',    labelZh: '5倍',  color: '#9333ea', text: '#f8fafc', tier: '5x' },
  { id: '0x',    mult: 0.0,  labelEn: '0×',    labelZh: '归零', color: '#1e293b', text: '#94a3b8', tier: '0x' },
  { id: '1.5x',  mult: 1.5,  labelEn: '1.5×',  labelZh: '1.5倍', color: '#16a34a', text: '#f8fafc', tier: '1.5x' },
  { id: '0.75x', mult: 0.75, labelEn: '0.75×', labelZh: '返还', color: '#0284c7', text: '#f8fafc', tier: '0.75x' },
  { id: '2.5x',  mult: 2.5,  labelEn: '2.5×',  labelZh: '2.5倍', color: '#d97706', text: '#f8fafc', tier: '2.5x' },
];

export const WOF_BOARD_TYPES = [
  { id: 'ALL',   en: 'WHEEL', zh: '转盘', hex: 0x0f766e, payMult: null },
  { id: '0.75x', en: '0.75×', zh: '返还', hex: 0x0284c7, payMult: 3.5 },
  { id: '1.5x',  en: '1.5×',  zh: '1.5倍', hex: 0x16a34a, payMult: 4.5 },
  { id: '2.5x',  en: '2.5×',  zh: '2.5倍', hex: 0xd97706, payMult: 5.5 },
  { id: '5x',    en: '5×',    zh: '5倍',  hex: 0x9333ea, payMult: 11.0 },
  { id: '15x',   en: '15×',   zh: '15倍', hex: 0xeab308, payMult: 22.0 },
];

export function resolveWofSpin(wager, selectedTypeId, rng) {
  const segmentIndex = rng ? rng.int(0, WOF_SEGMENTS.length - 1) : Math.floor(Math.random() * WOF_SEGMENTS.length);
  const seg = WOF_SEGMENTS[segmentIndex];
  const isPartialRefund = seg.mult > 0 && seg.mult < 1;

  let effectiveMult = seg.mult;
  if (selectedTypeId && selectedTypeId !== 'ALL') {
    const board = WOF_BOARD_TYPES.find((b) => b.id === selectedTypeId);
    effectiveMult = seg.tier === selectedTypeId ? (board?.payMult || seg.mult) : 0;
  }

  const payout = Math.round(wager * effectiveMult);
  return {
    segmentIndex,
    segment: seg,
    mult: effectiveMult,
    payout,
    won: payout > wager,
    isPartialRefund: selectedTypeId === 'ALL' && isPartialRefund,
  };
}

/**
 * Segment i is painted in canvas coordinates (Y-down, clockwise from +X).
 * When mapped onto a front-facing Three.js CircleGeometry (+X right, +Y up),
 * segment i sits at local angle = -(i + 0.5) * step (radians around +Z).
 * To bring segment i directly under the top 12-o'clock clapper (+π/2):
 *   localAngle + rotZ ≡ π/2 (mod 2π)
 *   => rotZ = π/2 + (i + 0.5) * step
 */
export function targetWheelZForSegment(segmentIndex) {
  const step = (Math.PI * 2) / WOF_SEGMENTS.length;
  return Math.PI / 2 + (segmentIndex + 0.5) * step;
}

/**
 * Inverse check: given final wheel rotation.z, returns which segment index
 * is visually directly under the top 12-o'clock clapper.
 */
export function segmentIndexFromWheelZ(rotZ) {
  const twoPi = Math.PI * 2;
  const step = twoPi / WOF_SEGMENTS.length;
  const rel = (((rotZ - Math.PI / 2) % twoPi) + twoPi) % twoPi;
  return Math.floor(rel / step) % WOF_SEGMENTS.length;
}

export function verifyWof200Rounds(seed = 'audit-wof-200') {
  const rng = new SeededRNG(seed);
  let mismatches = 0;
  for (let i = 0; i < 200; i++) {
    const mode = i % 4 === 0 ? '5x' : 'ALL';
    const out = resolveWofSpin(50, mode, rng);
    const extraRevs = rng.int(4, 9);
    const finalRotZ = targetWheelZForSegment(out.segmentIndex) - extraRevs * Math.PI * 2;
    const visualIdx = segmentIndexFromWheelZ(finalRotZ);
    if (visualIdx !== out.segmentIndex || WOF_SEGMENTS[visualIdx].mult !== out.segment.mult) {
      mismatches++;
    }
  }
  return { machine: 'wheel_of_fortune', rounds: 200, mismatches, passed: mismatches === 0 };
}
