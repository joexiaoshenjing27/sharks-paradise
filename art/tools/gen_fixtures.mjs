import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..', '..');
const OUT_DIR = path.join(REPO, 'game', 'tests', 'fixtures');
fs.mkdirSync(OUT_DIR, { recursive: true });

const imp = (rel) => import(pathToFileURL(path.join(REPO, rel)).href);

const { SeededRNG } = await imp('legacy/js/rng.js');
const roulette = await imp('legacy/js/machines/roulette/logic.js');
const wof = await imp('legacy/js/machines/wheel_of_fortune/logic.js');
const duck = await imp('legacy/js/machines/duck_race/logic.js');
const bj = await imp('legacy/js/machines/blackjack/logic.js');
const slots = await imp('legacy/js/machines/slots/logic.js');
const craps = await imp('legacy/js/machines/street_craps/logic.js');

// 1. RNG fixture
const rngSeq = [];
const r1 = new SeededRNG('D1-FIXTURE');
for (let i = 0; i < 32; i++) rngSeq.push(r1.next());
const rFork = r1.fork('child');
const rngForkSeq = [];
for (let i = 0; i < 16; i++) rngForkSeq.push(rFork.int(0, 999));
const rngShuffle = r1.shuffle([0, 1, 2, 3, 4, 5, 6, 7]);

// 2. Roulette (200 rounds)
const rouletteRng = new SeededRNG('fix-roulette-200');
const rouletteRounds = [];
for (let i = 0; i < 200; i++) {
  const spot = i % 3 === 0 ? `num:${i % 37}` : (i % 2 === 0 ? 'red' : 'dozen2');
  const out = roulette.resolveRouletteSpin({ [spot]: 50 }, rouletteRng);
  rouletteRounds.push({ spot, wager: 50, pocketIndex: out.pocketIndex, number: out.number, payout: out.payout });
}

// 3. Wheel of Fortune (200 rounds)
const wofRng = new SeededRNG('fix-wof-200');
const wofRounds = [];
for (let i = 0; i < 200; i++) {
  const out = wof.resolveWofSpin(100, null, wofRng);
  wofRounds.push({ wager: 100, segmentIndex: out.segmentIndex, mult: out.mult, payout: out.payout });
}

// 4. Duck Race (200 rounds)
const duckRng = new SeededRNG('fix-duck-200');
const duckRounds = [];
for (let i = 0; i < 200; i++) {
  const pick = i % 4;
  const out = duck.resolveDuckRace(50, pick, duckRng);
  duckRounds.push({ wager: 50, pick, winnerIndex: out.winnerIndex, payout: out.payout });
}

// 5. Blackjack (200 rounds)
const bjRng = new SeededRNG('fix-bj-200');
let shoe = bj.createShuffledShoe(bjRng, 6);
const draw = () => {
  if (shoe.length < 20) shoe = bj.createShuffledShoe(bjRng, 6);
  return shoe.pop();
};
const bjRounds = [];
for (let i = 0; i < 200; i++) {
  const p = [draw(), draw()];
  const d = [draw(), draw()];
  while (bj.evaluateBlackjackHand(p).total < 16) p.push(draw());
  const pe = bj.evaluateBlackjackHand(p);
  if (!pe.isBust && !pe.isBlackjack) {
    while (bj.evaluateBlackjackHand(d).total < 17) d.push(draw());
  }
  const out = bj.settleBlackjackOutcome(p, d, 100);
  bjRounds.push({ wager: 100, playerTotal: out.playerTotal, dealerTotal: out.dealerTotal, result: out.result, payout: out.payout });
}

// 6. Slots (200 rounds)
const slotsRng = new SeededRNG('fix-slots-200');
const slotsRounds = [];
for (let i = 0; i < 200; i++) {
  const out = slots.resolveSlotsSpin(50, slotsRng);
  slotsRounds.push({ wager: 50, stops: out.stops, mult: out.mult, payout: out.payout, matchType: out.matchType });
}

// 7. Street Craps (200 rounds)
const crapsRng = new SeededRNG('fix-craps-200');
const crapsTypes = ['pass', 'dont_pass', 'field', 'seven'];
const crapsRounds = [];
for (let i = 0; i < 200; i++) {
  const bt = crapsTypes[i % crapsTypes.length];
  let pt = null;
  let res = null;
  let rolls = 0;
  do {
    res = craps.resolveCrapsRoll(bt, 50, pt, crapsRng);
    pt = res.nextPoint;
    rolls++;
  } while (res.status === 'POINT' && rolls < 40);
  crapsRounds.push({ betType: bt, wager: 50, rolls, status: res.status, d1: res.d1, d2: res.d2, payout: res.payout });
}

const payload = {
  rng: { seq: rngSeq, forkSeq: rngForkSeq, shuffle: rngShuffle },
  roulette: rouletteRounds,
  wheel_of_fortune: wofRounds,
  duck_race: duckRounds,
  blackjack: bjRounds,
  slots: slotsRounds,
  street_craps: crapsRounds,
};

const outPath = path.join(OUT_DIR, 'rng_and_games.json');
fs.writeFileSync(outPath, JSON.stringify(payload, null, 2));
console.log('Generated fixtures:', outPath);
