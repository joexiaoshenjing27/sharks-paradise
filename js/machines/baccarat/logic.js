import { SeededRNG } from '../../rng.js';

export const BAC_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const BAC_SUITS = ['♠', '♥', '♦', '♣'];

export const BAC_SPOTS = [
  { id: 'player', en: 'PLAYER (2×)',    zh: '闲家 (2倍)',    bg: '#1d4ed8', hex: 0x2563eb },
  { id: 'tie',    en: 'TIE (9×)',       zh: '和局 (9倍)',    bg: '#15803d', hex: 0x16a34a },
  { id: 'banker', en: 'BANKER (1.95×)', zh: '庄家 (1.95倍)', bg: '#991b1b', hex: 0xdc2626 },
];

export function createBaccaratShoe(rng, decks = 8) {
  const shoe = [];
  for (let d = 0; d < decks; d++) {
    for (const suit of BAC_SUITS) {
      for (const rank of BAC_RANKS) {
        shoe.push({ rank, suit });
      }
    }
  }
  return rng ? rng.shuffle(shoe) : shoe;
}

export function baccaratCardPoints(rank) {
  if (rank === 'A') return 1;
  if (rank === '10' || rank === 'J' || rank === 'Q' || rank === 'K') return 0;
  return Number(rank);
}

export function baccaratHandTotal(cards) {
  let s = 0;
  for (const c of cards) s += baccaratCardPoints(c.rank);
  return s % 10;
}

/**
 * Resolves a complete official Punto Banco Baccarat hand including 3rd-card rules.
 */
export function dealBaccaratHand(shoe, betSpot, wager, rng) {
  const draw = () => {
    if (shoe.length < 12) {
      const fresh = createBaccaratShoe(rng, 8);
      shoe.push(...fresh);
    }
    return shoe.pop();
  };

  const playerCards = [draw(), draw()];
  const bankerCards = [draw(), draw()];
  const dealOrder = [
    { who: 'player', card: playerCards[0] },
    { who: 'banker', card: bankerCards[0] },
    { who: 'player', card: playerCards[1] },
    { who: 'banker', card: bankerCards[1] },
  ];

  const pInit = baccaratHandTotal(playerCards);
  const bInit = baccaratHandTotal(bankerCards);

  // Natural 8 or 9 stands immediately
  if (pInit < 8 && bInit < 8) {
    let p3Val = null;
    if (pInit <= 5) {
      const p3 = draw();
      playerCards.push(p3);
      dealOrder.push({ who: 'player', card: p3 });
      p3Val = baccaratCardPoints(p3.rank);
    }

    let bankerDraws = false;
    if (p3Val === null) {
      bankerDraws = bInit <= 5;
    } else {
      if (bInit <= 2) bankerDraws = true;
      else if (bInit === 3) bankerDraws = p3Val !== 8;
      else if (bInit === 4) bankerDraws = p3Val >= 2 && p3Val <= 7;
      else if (bInit === 5) bankerDraws = p3Val >= 4 && p3Val <= 7;
      else if (bInit === 6) bankerDraws = p3Val === 6 || p3Val === 7;
    }

    if (bankerDraws) {
      const b3 = draw();
      bankerCards.push(b3);
      dealOrder.push({ who: 'banker', card: b3 });
    }
  }

  const playerTotal = baccaratHandTotal(playerCards);
  const bankerTotal = baccaratHandTotal(bankerCards);
  const winner = playerTotal > bankerTotal ? 'player' : (bankerTotal > playerTotal ? 'banker' : 'tie');

  let mult = 0;
  if (betSpot === 'tie') {
    mult = winner === 'tie' ? 9.0 : 0;
  } else if (betSpot === 'player') {
    mult = winner === 'player' ? 2.0 : (winner === 'tie' ? 1.0 : 0);
  } else {
    mult = winner === 'banker' ? 1.95 : (winner === 'tie' ? 1.0 : 0);
  }

  const payout = Math.round(wager * mult);
  return {
    playerCards,
    bankerCards,
    dealOrder,
    playerTotal,
    bankerTotal,
    winner,
    betSpot,
    mult,
    payout,
    won: payout > wager,
  };
}

export function verifyBaccarat200Rounds(seed = 'audit-baccarat-200') {
  const rng = new SeededRNG(seed);
  const shoe = createBaccaratShoe(rng, 8);
  const spots = ['player', 'banker', 'tie'];
  let mismatches = 0;
  for (let i = 0; i < 200; i++) {
    const out = dealBaccaratHand(shoe, spots[i % 3], 100, rng);
    const visP = baccaratHandTotal(out.playerCards);
    const visB = baccaratHandTotal(out.bankerCards);
    const visW = visP > visB ? 'player' : (visB > visP ? 'banker' : 'tie');
    if (visP !== out.playerTotal || visB !== out.bankerTotal || visW !== out.winner) {
      mismatches++;
    }
    if (out.dealOrder.length !== out.playerCards.length + out.bankerCards.length) {
      mismatches++;
    }
  }
  return { machine: 'baccarat', rounds: 200, mismatches, passed: mismatches === 0 };
}
