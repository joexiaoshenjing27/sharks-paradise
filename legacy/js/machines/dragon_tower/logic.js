import { SeededRNG } from '../../rng.js';

export const DT_DIFFICULTIES = {
  easy: {
    id: 'easy',
    en: 'EASY',
    zh: '简单',
    cols: 4,
    bombsPerRow: 1,
    rows: 6,
    mults: [1.28, 1.68, 2.22, 2.95, 3.92, 5.20],
  },
  medium: {
    id: 'medium',
    en: 'MED',
    zh: '中等',
    cols: 3,
    bombsPerRow: 1,
    rows: 6,
    mults: [1.44, 2.12, 3.15, 4.68, 6.95, 10.30],
  },
  hard: {
    id: 'hard',
    en: 'HARD',
    zh: '困难',
    cols: 3,
    bombsPerRow: 2,
    rows: 6,
    mults: [2.85, 8.20, 23.50, 67.00, 190.00, 540.00],
  },
};

export function generateDragonTowerGrid(rng, difficultyId = 'medium') {
  const cfg = DT_DIFFICULTIES[difficultyId] || DT_DIFFICULTIES.medium;
  const rows = [];
  for (let r = 0; r < cfg.rows; r++) {
    const indices = Array.from({ length: cfg.cols }, (_, i) => i);
    const shuffled = rng ? rng.shuffle(indices) : indices;
    const bombSet = new Set(shuffled.slice(0, cfg.bombsPerRow));
    const row = [];
    for (let c = 0; c < cfg.cols; c++) {
      row.push(bombSet.has(c) ? 'bomb' : 'egg');
    }
    rows.push(row);
  }
  return { difficultyId: cfg.id, cfg, rows };
}

export function stepDragonTower(grid, rowIdx, colIdx) {
  if (!grid || rowIdx < 0 || rowIdx >= grid.cfg.rows || colIdx < 0 || colIdx >= grid.cfg.cols) {
    return { valid: false, safe: false, mult: 0 };
  }
  const cell = grid.rows[rowIdx][colIdx];
  const safe = cell === 'egg';
  const mult = safe ? grid.cfg.mults[rowIdx] : 0;
  return {
    valid: true,
    safe,
    cell,
    mult,
    isTop: safe && rowIdx === grid.cfg.rows - 1,
  };
}

export function verifyDragonTower200Rounds(seed = 202615) {
  const rng = new SeededRNG(seed);
  const diffs = ['easy', 'medium', 'hard'];
  let mismatches = 0;
  let wins = 0;
  for (let i = 0; i < 200; i++) {
    const diff = diffs[i % diffs.length];
    const bet = 20 + (i % 5) * 20;
    const grid = generateDragonTowerGrid(rng, diff);
    const targetCashoutRow = rng.int(0, 3);
    let currentMult = 0;
    let busted = false;
    for (let r = 0; r <= targetCashoutRow; r++) {
      const pickCol = rng.int(0, grid.cfg.cols - 1);
      const step = stepDragonTower(grid, r, pickCol);
      const expectedSafe = grid.rows[r][pickCol] === 'egg';
      if (step.safe !== expectedSafe) mismatches++;
      if (!step.safe) {
        busted = true;
        currentMult = 0;
        break;
      }
      currentMult = step.mult;
      if (currentMult !== grid.cfg.mults[r]) mismatches++;
    }
    const payout = busted ? 0 : Math.round(bet * currentMult);
    if (!busted && payout <= 0) mismatches++;
    if (busted && payout !== 0) mismatches++;
    if (!busted) wins++;
  }
  return { game: 'dragon_tower', rounds: 200, wins, mismatches };
}
