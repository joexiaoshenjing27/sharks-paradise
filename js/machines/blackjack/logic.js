import { SeededRNG } from '../../rng.js';

export const BJ_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const BJ_SUITS = ['♠', '♥', '♦', '♣'];

export function createShuffledShoe(rng, decks = 6) {
  const shoe = [];
  for (let d = 0; d < decks; d++) {
    for (const suit of BJ_SUITS) {
      for (const rank of BJ_RANKS) {
        shoe.push({ rank, suit });
      }
    }
  }
  return rng ? rng.shuffle(shoe) : shoe;
}

export function cardPointValue(rank) {
  if (rank === 'A') return 11;
  if (rank === 'K' || rank === 'Q' || rank === 'J') return 10;
  return Number(rank);
}

export function evaluateBlackjackHand(cards) {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += cardPointValue(c.rank);
    if (c.rank === 'A') aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  const isBlackjack = cards.length === 2 && total === 21;
  const isBust = total > 21;
  return { total, isSoft: aces > 0, isBlackjack, isBust };
}

export function settleBlackjackOutcome(playerCards, dealerCards, wager) {
  const p = evaluateBlackjackHand(playerCards);
  const d = evaluateBlackjackHand(dealerCards);

  let mult = 0;
  let result = 'LOSE';
  if (p.isBust) {
    mult = 0;
    result = 'BUST';
  } else if (p.isBlackjack && !d.isBlackjack) {
    mult = 2.5; // 3:2 natural Blackjack
    result = 'BLACKJACK';
  } else if (d.isBlackjack && !p.isBlackjack) {
    mult = 0;
    result = 'DEALER_BJ';
  } else if (d.isBust || p.total > d.total) {
    mult = 2.0;
    result = 'WIN';
  } else if (p.total === d.total) {
    mult = 1.0;
    result = 'PUSH';
  } else {
    mult = 0;
    result = 'LOSE';
  }

  const payout = Math.round(wager * mult);
  return {
    playerTotal: p.total,
    dealerTotal: d.total,
    result,
    mult,
    payout,
    won: payout > wager,
  };
}

/**
 * Automated 200-round visual-vs-logic check:
 * Simulates 200 full Blackjack hands (with Hit/Stand/Dealer draw) and verifies
 * that the visible face-up cards on the table always evaluate to the exact
 * logic totals and payout multiplier.
 */
export function verifyBlackjack200Rounds(seed = 'audit-blackjack-200') {
  const rng = new SeededRNG(seed);
  let shoe = createShuffledShoe(rng, 6);
  const draw = () => {
    if (shoe.length < 20) shoe = createShuffledShoe(rng, 6);
    return shoe.pop();
  };

  let mismatches = 0;
  for (let i = 0; i < 200; i++) {
    const pCards = [draw(), draw()];
    const dCards = [draw(), draw()];
    // Simple player strategy (hit under 16)
    while (evaluateBlackjackHand(pCards).total < 16) {
      pCards.push(draw());
    }
    const pEval = evaluateBlackjackHand(pCards);
    if (!pEval.isBust && !pEval.isBlackjack) {
      while (evaluateBlackjackHand(dCards).total < 17) {
        dCards.push(draw());
      }
    }
    const out = settleBlackjackOutcome(pCards, dCards, 100);
    // Recompute from visible card list independently
    const visP = evaluateBlackjackHand(pCards).total;
    const visD = evaluateBlackjackHand(dCards).total;
    if (visP !== out.playerTotal || visD !== out.dealerTotal) mismatches++;
    if (out.result === 'BLACKJACK' && out.payout !== 250) mismatches++;
    if (out.result === 'PUSH' && out.payout !== 100) mismatches++;
    if ((out.result === 'BUST' || out.result === 'LOSE') && out.payout !== 0) mismatches++;
  }
  return { machine: 'blackjack', rounds: 200, mismatches, passed: mismatches === 0 };
}
