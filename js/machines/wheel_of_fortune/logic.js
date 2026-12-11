import { SeededRNG } from '../../rng.js';

/**
 * 24-segment direct-multiplier Wheel of Fortune (exact RTP = 23.2 / 24 = 96.67%)
 * - No multiplier picking: whatever wedge the top clapper lands on is your exact payout multiplier.
 * - Distribution: 8× (1), 4× (1), 2× (2), 1.5× (2), 0.5× (7), 0.1× (7), 0× (4).
 */
export const WOF_SEGMENTS = [
  { id: '8x',   mult: 8.0, labelEn: '8×',   labelZh: '8倍',   color: '#eab308', text: '#0f172a', tier: '8x' },
  { id: '0.1x', mult: 0.1, labelEn: '0.1×', labelZh: '0.1倍', color: '#475569', text: '#f1f5f9', tier: '0.1x' },
  { id: '0.5x', mult: 0.5, labelEn: '0.5×', labelZh: '0.5倍', color: '#0284c7', text: '#f8fafc', tier: '0.5x' },
  { id: '0x',   mult: 0.0, labelEn: '0×',   labelZh: '归零',  color: '#1e293b', text: '#94a3b8', tier: '0x' },
  { id: '1.5x', mult: 1.5, labelEn: '1.5×', labelZh: '1.5倍', color: '#16a34a', text: '#f8fafc', tier: '1.5x' },
  { id: '0.1x', mult: 0.1, labelEn: '0.1×', labelZh: '0.1倍', color: '#475569', text: '#f1f5f9', tier: '0.1x' },
  { id: '0.5x', mult: 0.5, labelEn: '0.5×', labelZh: '0.5倍', color: '#0284c7', text: '#f8fafc', tier: '0.5x' },
  { id: '2x',   mult: 2.0, labelEn: '2×',   labelZh: '2倍',   color: '#d97706', text: '#f8fafc', tier: '2x' },
  { id: '0.1x', mult: 0.1, labelEn: '0.1×', labelZh: '0.1倍', color: '#475569', text: '#f1f5f9', tier: '0.1x' },
  { id: '0x',   mult: 0.0, labelEn: '0×',   labelZh: '归零',  color: '#1e293b', text: '#94a3b8', tier: '0x' },
  { id: '0.5x', mult: 0.5, labelEn: '0.5×', labelZh: '0.5倍', color: '#0284c7', text: '#f8fafc', tier: '0.5x' },
  { id: '0.1x', mult: 0.1, labelEn: '0.1×', labelZh: '0.1倍', color: '#475569', text: '#f1f5f9', tier: '0.1x' },
  { id: '4x',   mult: 4.0, labelEn: '4×',   labelZh: '4倍',   color: '#9333ea', text: '#f8fafc', tier: '4x' },
  { id: '0.1x', mult: 0.1, labelEn: '0.1×', labelZh: '0.1倍', color: '#475569', text: '#f1f5f9', tier: '0.1x' },
  { id: '0.5x', mult: 0.5, labelEn: '0.5×', labelZh: '0.5倍', color: '#0284c7', text: '#f8fafc', tier: '0.5x' },
  { id: '0x',   mult: 0.0, labelEn: '0×',   labelZh: '归零',  color: '#1e293b', text: '#94a3b8', tier: '0x' },
  { id: '1.5x', mult: 1.5, labelEn: '1.5×', labelZh: '1.5倍', color: '#16a34a', text: '#f8fafc', tier: '1.5x' },
  { id: '0.5x', mult: 0.5, labelEn: '0.5×', labelZh: '0.5倍', color: '#0284c7', text: '#f8fafc', tier: '0.5x' },
  { id: '0.1x', mult: 0.1, labelEn: '0.1×', labelZh: '0.1倍', color: '#475569', text: '#f1f5f9', tier: '0.1x' },
  { id: '2x',   mult: 2.0, labelEn: '2×',   labelZh: '2倍',   color: '#d97706', text: '#f8fafc', tier: '2x' },
  { id: '0.5x', mult: 0.5, labelEn: '0.5×', labelZh: '0.5倍', color: '#0284c7', text: '#f8fafc', tier: '0.5x' },
  { id: '0x',   mult: 0.0, labelEn: '0×',   labelZh: '归零',  color: '#1e293b', text: '#94a3b8', tier: '0x' },
  { id: '0.5x', mult: 0.5, labelEn: '0.5×', labelZh: '0.5倍', color: '#0284c7', text: '#f8fafc', tier: '0.5x' },
  { id: '0.1x', mult: 0.1, labelEn: '0.1×', labelZh: '0.1倍', color: '#475569', text: '#f1f5f9', tier: '0.1x' },
];

export function resolveWofSpin(wager, _selectedTypeId, rng) {
  const segmentIndex = rng ? rng.int(0, WOF_SEGMENTS.length - 1) : Math.floor(Math.random() * WOF_SEGMENTS.length);
  const seg = WOF_SEGMENTS[segmentIndex];
  const effectiveMult = seg.mult;
  const payout = Math.round(wager * effectiveMult);
  const isPartialRefund = effectiveMult > 0 && effectiveMult < 1;

  return {
    segmentIndex,
    segment: seg,
    mult: effectiveMult,
    payout,
    won: payout > wager,
    isPartialRefund,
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
    const out = resolveWofSpin(100, null, rng);
    const extraRevs = rng.int(4, 9);
    const finalRotZ = targetWheelZForSegment(out.segmentIndex) - extraRevs * Math.PI * 2;
    const visualIdx = segmentIndexFromWheelZ(finalRotZ);
    const expectedPayout = Math.round(100 * WOF_SEGMENTS[visualIdx].mult);
    if (visualIdx !== out.segmentIndex || WOF_SEGMENTS[visualIdx].mult !== out.mult || out.payout !== expectedPayout) {
      mismatches++;
    }
  }
  return { machine: 'wheel_of_fortune', rounds: 200, mismatches, passed: mismatches === 0 };
}
