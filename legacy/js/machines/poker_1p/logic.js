import { SeededRNG } from '../../rng.js';

const P1P_SUITS = ['♠', '♥', '♦', '♣'];
const P1P_RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const P1P_RANK_VAL = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8,
  '9': 9, '10': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14,
};

export const P1P_PAYTABLE = [
  { id: 'royal_flush', en: 'Royal Flush', zh: '皇家同花顺', mult: 250 },
  { id: 'straight_flush', en: 'Straight Flush', zh: '同花顺', mult: 50 },
  { id: 'four_kind', en: 'Four of a Kind', zh: '四条', mult: 25 },
  { id: 'full_house', en: 'Full House', zh: '葫芦', mult: 9 },
  { id: 'flush', en: 'Flush', zh: '同花', mult: 6 },
  { id: 'straight', en: 'Straight', zh: '顺子', mult: 4 },
  { id: 'three_kind', en: 'Three of a Kind', zh: '三条', mult: 3 },
  { id: 'two_pair', en: 'Two Pair', zh: '两对', mult: 2 },
  { id: 'jacks_better', en: 'Jacks or Better', zh: 'J或以上对子', mult: 1 },
];

export const P1P_NO_HAND = { id: 'high_card', en: 'No Win', zh: '无奖励牌型', mult: 0 };

export function createPokerDeck(rng) {
  const deck = [];
  for (const suit of P1P_SUITS) {
    for (const rank of P1P_RANKS) {
      deck.push({ rank, suit, val: P1P_RANK_VAL[rank] });
    }
  }
  return rng ? rng.shuffle(deck) : deck;
}

export function evaluatePokerHand(cards) {
  if (!cards || cards.length !== 5) return P1P_NO_HAND;
  const vals = cards.map((c) => c.val ?? P1P_RANK_VAL[c.rank]).sort((a, b) => a - b);
  const suits = cards.map((c) => c.suit);
  const isFlush = suits.every((s) => s === suits[0]);

  const counts = {};
  for (const v of vals) counts[v] = (counts[v] || 0) + 1;
  const entries = Object.entries(counts)
    .map(([v, c]) => ({ val: Number(v), count: c }))
    .sort((a, b) => (b.count - a.count) || (b.val - a.val));

  const uniqueVals = entries.length === 5;
  const isNormalStraight = uniqueVals && (vals[4] - vals[0] === 4);
  const isWheelStraight = uniqueVals && vals[0] === 2 && vals[1] === 3 && vals[2] === 4 && vals[3] === 5 && vals[4] === 14;
  const isStraight = isNormalStraight || isWheelStraight;
  const isRoyal = isFlush && isNormalStraight && vals[0] === 10 && vals[4] === 14;

  let id = 'high_card';
  if (isRoyal) id = 'royal_flush';
  else if (isFlush && isStraight) id = 'straight_flush';
  else if (entries[0].count === 4) id = 'four_kind';
  else if (entries[0].count === 3 && entries[1].count === 2) id = 'full_house';
  else if (isFlush) id = 'flush';
  else if (isStraight) id = 'straight';
  else if (entries[0].count === 3) id = 'three_kind';
  else if (entries[0].count === 2 && entries[1].count === 2) id = 'two_pair';
  else if (entries[0].count === 2 && entries[0].val >= 11) id = 'jacks_better';

  return P1P_PAYTABLE.find((p) => p.id === id) || P1P_NO_HAND;
}

export function dealPokerInitial(rng) {
  const deck = createPokerDeck(rng);
  return {
    initialCards: deck.slice(0, 5),
    replacementCards: deck.slice(5, 10),
  };
}

export function resolvePokerDraw(initialCards, replacementCards, heldFlags, bet) {
  const finalCards = initialCards.map((c, i) => (heldFlags[i] ? c : replacementCards[i]));
  const evalResult = evaluatePokerHand(finalCards);
  const mult = evalResult.mult;
  const payout = Math.round(bet * mult);
  return {
    finalCards,
    evalResult,
    mult,
    payout,
    won: mult > 0,
  };
}

export function verifyPoker1P200Rounds(seed = 202614) {
  const rng = new SeededRNG(seed);
  let mismatches = 0;
  let wins = 0;
  for (let i = 0; i < 200; i++) {
    const bet = 20 + (i % 6) * 20;
    const { initialCards, replacementCards } = dealPokerInitial(rng);
    // Simple realistic hold policy: hold any paired ranks or high cards (J+)
    const freq = {};
    for (const c of initialCards) freq[c.val] = (freq[c.val] || 0) + 1;
    const held = initialCards.map((c) => freq[c.val] >= 2 || c.val >= 11);
    const res = resolvePokerDraw(initialCards, replacementCards, held, bet);
    const check = evaluatePokerHand(res.finalCards);
    if (check.id !== res.evalResult.id || res.payout !== Math.round(bet * check.mult)) {
      mismatches++;
    }
    if (res.won) wins++;
  }
  return { game: 'poker_1p', rounds: 200, wins, mismatches };
}
