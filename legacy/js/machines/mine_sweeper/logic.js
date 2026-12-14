import { SeededRNG } from '../../rng.js';

export const MS_TOTAL_TILES = 25;
export const MS_MINE_OPTIONS = [3, 5, 10];

export function calcMinesMultiplier(gemsFound, mineCount) {
  if (gemsFound <= 0) return 0;
  let prob = 1;
  for (let i = 0; i < gemsFound; i++) {
    prob *= (MS_TOTAL_TILES - mineCount - i) / (MS_TOTAL_TILES - i);
  }
  if (prob <= 0) return 0;
  return Math.max(1.01, Math.round((0.97 / prob) * 100) / 100);
}

export function generateMinesBoard(rng, mineCount = 5) {
  const count = MS_MINE_OPTIONS.includes(mineCount) ? mineCount : 5;
  const indices = Array.from({ length: MS_TOTAL_TILES }, (_, i) => i);
  const shuffled = rng ? rng.shuffle(indices) : indices;
  const mineSet = new Set(shuffled.slice(0, count));
  const cells = [];
  for (let i = 0; i < MS_TOTAL_TILES; i++) {
    cells.push(mineSet.has(i) ? 'mine' : 'gem');
  }
  return { mineCount: count, cells };
}

export function verifyMineSweeper200Rounds(seed = 202616) {
  const rng = new SeededRNG(seed);
  let mismatches = 0;
  let wins = 0;
  for (let i = 0; i < 200; i++) {
    const mineCount = MS_MINE_OPTIONS[i % MS_MINE_OPTIONS.length];
    const bet = 20 + (i % 6) * 15;
    const board = generateMinesBoard(rng, mineCount);
    const actualMines = board.cells.filter((c) => c === 'mine').length;
    if (actualMines !== mineCount) mismatches++;

    const order = rng.shuffle(Array.from({ length: MS_TOTAL_TILES }, (_, k) => k));
    const targetPicks = rng.int(1, 4);
    let gems = 0;
    let hitMine = false;
    for (let p = 0; p < targetPicks; p++) {
      const idx = order[p];
      if (board.cells[idx] === 'mine') {
        hitMine = true;
        break;
      }
      gems++;
    }
    const mult = hitMine ? 0 : calcMinesMultiplier(gems, mineCount);
    const payout = hitMine ? 0 : Math.round(bet * mult);
    if (!hitMine && (mult <= 1.0 || payout <= bet)) mismatches++;
    if (hitMine && payout !== 0) mismatches++;
    if (!hitMine) wins++;
  }
  return { game: 'mine_sweeper', rounds: 200, wins, mismatches };
}
