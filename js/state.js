import { CONFIG } from './config.js';
import { SeededRNG, generateDaySeed } from './rng.js';

/**
 * Central Game State Store (Phase 2).
 * Manages the full day loop: lobby -> elevator -> casino -> summary -> next day (or punishment),
 * P&L history for the end-of-day graph, seeded floor layouts, and localStorage save slots.
 */
export class GameState {
  constructor() {
    this.listeners = new Map();
    this.activeSlot = 0;
    this.settings = this.loadSettings();
    this.resetRun();
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
    return () => this.listeners.get(event)?.delete(fn);
  }

  emit(event, payload) {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) fn(payload);
  }

  computeQuota(day, difficulty, carryExcess = 0) {
    const baseList = CONFIG.CAMPAIGN.BASE_QUOTAS;
    let base;
    if (day <= baseList.length) {
      base = baseList[day - 1];
    } else {
      base = Math.round(baseList[baseList.length - 1] * Math.pow(CONFIG.CAMPAIGN.ENDLESS_GROWTH_MULT, day - baseList.length));
    }
    const mult = CONFIG.DIFFICULTIES[difficulty]?.quotaGrowthMult ?? 1.0;
    return Math.round((base + carryExcess * CONFIG.CAMPAIGN.EXCESS_CARRY_FACTOR) * mult);
  }

  resetRun(customRules = {}) {
    const rules = { ...CONFIG.DEFAULT_RULES, ...customRules };
    const day = 1;
    const daySeed = generateDaySeed(day);
    const rng = new SeededRNG(daySeed);

    this.data = {
      phase: 'lobby', // 'lobby' | 'elevator' | 'casino' | 'summary' | 'punishment'
      day,
      floor: 1,
      daySeed,
      rules,
      balance: rules.startingMoney,
      dayStartBalance: rules.startingMoney,
      quota: this.computeQuota(day, rules.difficulty, 0),
      tickets: rules.startingTickets,
      timerRemaining: rules.timerSeconds,
      timerRunning: false,
      inCardboardBox: true,
      phoneAnswered: false,
      sketchyCollected: false,
      challenge: null,
      challengeRerolls: 0,
      shopRerolls: 0,
      shopStock: [],
      purchasedForElevator: [],
      inventory: [], // Items handed over by Sketchy Guy in the elevator
      heldItem: null,
      bodyParts: { eye: true, mouth: true, body: true },
      cosmetics: {
        ownedHats: ['none'],
        ownedOutfits: ['hoodie_teal'],
        ownedAccessories: ['none'],
        equippedHat: 'none',
        equippedOutfit: 'hoodie_teal',
        equippedAccessory: 'none',
      },
      lobbyStats: {
        hoopsScored: 0,
        plushiesFound: [],
      },
      // Phase 2: Casino day tracking
      floorTableOrder: [],
      winStreak: 0,
      pnlHistory: [{ label: 'Start', balance: rules.startingMoney, time: 0 }],
      lastSummary: null,
    };

    this.rollShopStock(rng.fork('shop'));
    this.rollChallenge(rng.fork('challenge'));
    this.rollFloorLayout(rng.fork('layout'));
    this.saveSlot(this.activeSlot);
    this.emit('phaseChanged', 'lobby');
    this.emit('stateChanged', this.data);
  }

  getFloorConfig() {
    return CONFIG.FLOORS[Math.min(this.data.floor - 1, CONFIG.FLOORS.length - 1)];
  }

  rollShopStock(rngInstance) {
    const rng = rngInstance || new SeededRNG(`${this.data.daySeed}::shop::${this.data.shopRerolls}`);
    const shuffled = rng.shuffle(CONFIG.ITEMS);
    this.data.shopStock = shuffled.slice(0, CONFIG.SHOP.SHELF_SLOTS).map((item, idx) => ({
      ...item,
      slotIndex: idx,
      inBox: false,
      purchased: false,
    }));
    this.emit('shopChanged', this.data.shopStock);
  }

  rollChallenge(rngInstance) {
    const rng = rngInstance || new SeededRNG(`${this.data.daySeed}::challenge::${this.data.challengeRerolls}`);
    const pool = CONFIG.CHALLENGES.filter((c) => c.floor <= this.data.floor);
    const currentId = this.data.challenge?.id;
    const candidates = pool.length > 1 ? pool.filter((c) => c.id !== currentId) : pool;
    const picked = rng.pick(candidates);
    this.data.challenge = { ...picked, completed: false };
    this.emit('stateChanged', this.data);
  }

  rollFloorLayout(rngInstance) {
    const rng = rngInstance || new SeededRNG(`${this.data.daySeed}::layout`);
    const f = this.data.floor;
    const f1 = CONFIG.FLOORS[0].tables;
    const f2 = CONFIG.FLOORS[1].tables;
    const f3 = CONFIG.FLOORS[2].tables;
    if (f === 1) {
      this.data.floorTableOrder = rng.shuffle(f1);
    } else if (f === 2) {
      this.data.floorTableOrder = rng.shuffle(f2);
    } else if (f === 3) {
      const extras = rng.shuffle([...f1, ...f2]).slice(0, 2);
      this.data.floorTableOrder = rng.shuffle([...f3, ...extras]);
    } else {
      this.data.floorTableOrder = rng.shuffle([...f1, ...f2, ...f3]).slice(0, 6);
    }
  }

  flipFinalCoin() {
    const rng = new SeededRNG(`${this.data.daySeed}::day13_coin`);
    return rng.next() < 0.5;
  }

  jumpToFloorForDebug(floorNum) {
    const f = Math.max(1, Math.min(4, floorNum));
    this.data.floor = f;
    this.data.day = (f - 1) * 3 + 1;
    this.data.quota = this.computeQuota(this.data.day, this.data.rules.difficulty, 0);
    const fc = this.getFloorConfig();
    if (this.data.balance < fc.minBet * 4) this.data.balance = fc.minBet * 10;
    this.rollFloorLayout();
    this.enterCasino();
  }

  jumpToDay13ForDebug() {
    this.data.day = CONFIG.CAMPAIGN.FINAL_DAY;
    this.data.floor = 4;
    this.data.phase = 'day13';
    this.data.timerRunning = false;
    if (this.data.balance < CONFIG.CAMPAIGN.FINAL_DEBT) this.data.balance = CONFIG.CAMPAIGN.FINAL_DEBT;
    this.emit('phaseChanged', 'day13');
    this.emit('stateChanged', this.data);
  }

  addBalance(delta, reason = null) {
    this.data.balance = Math.max(0, Math.round(this.data.balance + delta));
    if (reason) {
      const elapsed = Math.max(0, Math.round(this.data.rules.timerSeconds - this.data.timerRemaining));
      this.data.pnlHistory.push({ label: reason, balance: this.data.balance, time: elapsed });
    }
    this.emit('balanceChanged', { balance: this.data.balance, delta });
    this.emit('stateChanged', this.data);
  }

  addTickets(delta) {
    this.data.tickets = Math.max(0, Math.round(this.data.tickets + delta));
    this.emit('ticketsChanged', { tickets: this.data.tickets, delta });
    this.emit('stateChanged', this.data);
  }

  recordBetOutcome({ gameId, bet, payout, won, isAllIn }) {
    if (won) this.data.winStreak++;
    else if (payout < bet) this.data.winStreak = 0;

    // Check Floor 1 challenge completion live
    const ch = this.data.challenge;
    if (ch && !ch.completed) {
      let done = false;
      if (ch.id === 'big_bet' && bet >= 500) done = true;
      if (ch.id === 'win_streak' && this.data.winStreak >= 3) done = true;
      if (ch.id === 'duck_winner' && gameId === 'duck_race' && won) done = true;
      if (ch.id === 'all_in_win' && isAllIn && won) done = true;
      if (done) {
        ch.completed = true;
        this.addTickets(ch.rewardTickets);
        this.emit('challengeCompleted', ch);
      }
    }
    this.emit('stateChanged', this.data);
  }

  setBodyPart(partKey, owned) {
    if (!(partKey in this.data.bodyParts)) return;
    this.data.bodyParts[partKey] = owned;
    this.emit('bodyPartsChanged', this.data.bodyParts);
    this.emit('stateChanged', this.data);
  }

  setHeldItem(item) {
    this.data.heldItem = item;
    this.emit('heldItemChanged', item);
    this.emit('stateChanged', this.data);
  }

  answerPhone() {
    this.data.phoneAnswered = true;
    this.emit('stateChanged', this.data);
  }

  exitCardboardBox() {
    this.data.inCardboardBox = false;
    this.emit('stateChanged', this.data);
  }

  recordPlushie(id) {
    if (!this.data.lobbyStats.plushiesFound.includes(id)) {
      this.data.lobbyStats.plushiesFound.push(id);
      this.emit('stateChanged', this.data);
      return true;
    }
    return false;
  }

  // ---- Day Loop Phase Transitions ----
  enterElevator() {
    this.data.phase = 'elevator';
    this.data.sketchyCollected = false;
    this.data.heldItem = null;
    this.emit('heldItemChanged', null);
    this.emit('phaseChanged', 'elevator');
    this.emit('stateChanged', this.data);
  }

  grantItem(itemId) {
    const def = CONFIG.ITEMS.find((x) => x.id === itemId);
    if (!def) return null;
    const entry = {
      uid: 'it_' + Math.random().toString(36).slice(2, 9),
      id: def.id,
      name: def.name,
      icon: def.icon,
      color: def.color,
      passive: !!def.passive,
    };
    this.data.inventory.push(entry);
    this.emit('stateChanged', this.data);
    return entry;
  }

  collectFromSketchy() {
    if (this.data.sketchyCollected) return [];
    this.data.sketchyCollected = true;
    const handed = [];
    for (const raw of this.data.purchasedForElevator) {
      const entry = this.grantItem(raw.id);
      if (entry) handed.push(entry);
    }
    this.data.purchasedForElevator = [];
    this.emit('stateChanged', this.data);
    return handed;
  }

  enterCasino() {
    this.data.phase = 'casino';
    this.data.timerRemaining = this.data.rules.timerSeconds;
    this.data.timerRunning = this.data.rules.timerEnabled;
    this.data.dayStartBalance = this.data.balance;
    this.data.winStreak = 0;
    this.data.pnlHistory = [{ label: 'Floor Open', balance: this.data.balance, time: 0 }];
    this.emit('phaseChanged', 'casino');
    this.emit('stateChanged', this.data);
  }

  settleDay(reason = 'timer') {
    if (this.data.phase !== 'casino') return null;
    this.data.timerRunning = false;
    const { balance, quota } = this.data;
    const met = balance >= quota && balance > 0;
    const ratio = quota > 0 ? balance / quota : 0;
    const excessPct = Math.round(ratio * 100);
    const excessAmount = Math.max(0, balance - quota);

    let baseTickets = 0;
    let bonusTickets = 0;
    if (met) {
      baseTickets = CONFIG.CAMPAIGN.BASE_CLEAR_TICKETS;
      for (const bp of CONFIG.CAMPAIGN.EXCESS_BREAKPOINTS) {
        if (ratio >= bp.ratio) bonusTickets = Math.max(bonusTickets, bp.bonusTickets);
      }
      this.addTickets(baseTickets + bonusTickets);
    }

    const summary = {
      day: this.data.day,
      floor: this.data.floor,
      reason,
      met,
      balance,
      quota,
      excessPct,
      excessAmount,
      baseTickets,
      bonusTickets,
      totalTicketsEarned: baseTickets + bonusTickets,
      challengeCompleted: !!this.data.challenge?.completed,
      pnlHistory: this.data.pnlHistory.slice(),
    };

    this.data.lastSummary = summary;
    this.data.phase = met ? 'summary' : 'punishment';
    this.emit('daySettled', summary);
    this.emit('stateChanged', this.data);
    return summary;
  }

  advanceToNextDay() {
    const prevExcess = this.data.lastSummary?.excessAmount || 0;
    this.data.day += 1;
    if (this.data.day >= CONFIG.CAMPAIGN.FINAL_DAY && !this.data.rules.endlessMode) {
      this.data.floor = 4;
      this.data.phase = 'day13';
      this.data.timerRunning = false;
      this.saveSlot(this.activeSlot);
      this.emit('phaseChanged', 'day13');
      this.emit('stateChanged', this.data);
      return;
    }
    this.data.floor = Math.min(CONFIG.CAMPAIGN.TOTAL_FLOORS, Math.ceil(this.data.day / CONFIG.CAMPAIGN.DAYS_PER_FLOOR));
    this.data.daySeed = generateDaySeed(this.data.day);
    const rng = new SeededRNG(this.data.daySeed);

    this.data.quota = this.computeQuota(this.data.day, this.data.rules.difficulty, prevExcess);
    this.data.timerRemaining = this.data.rules.timerSeconds;
    this.data.timerRunning = false;
    this.data.phase = 'lobby';
    this.data.inCardboardBox = true;
    this.data.phoneAnswered = false;
    this.data.sketchyCollected = false;
    this.data.shopRerolls = 0;
    this.data.challengeRerolls = 0;
    this.data.heldItem = null;

    this.rollShopStock(rng.fork('shop'));
    this.rollChallenge(rng.fork('challenge'));
    this.rollFloorLayout(rng.fork('layout'));
    this.saveSlot(this.activeSlot);

    this.emit('heldItemChanged', null);
    this.emit('phaseChanged', 'lobby');
    this.emit('stateChanged', this.data);
  }

  saveSlot(slotIndex = this.activeSlot) {
    try {
      localStorage.setItem(CONFIG.META.SAVE_KEY_PREFIX + slotIndex, JSON.stringify({
        savedAt: Date.now(),
        version: CONFIG.META.VERSION,
        data: this.data,
      }));
    } catch (_) {}
  }

  loadSlot(slotIndex) {
    try {
      const raw = localStorage.getItem(CONFIG.META.SAVE_KEY_PREFIX + slotIndex);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed?.data) return false;
      this.activeSlot = slotIndex;
      this.data = parsed.data;
      this.emit('phaseChanged', this.data.phase);
      this.emit('stateChanged', this.data);
      this.emit('shopChanged', this.data.shopStock);
      this.emit('bodyPartsChanged', this.data.bodyParts);
      return true;
    } catch (_) {
      return false;
    }
  }

  listSlots() {
    const slots = [];
    for (let i = 0; i < CONFIG.META.MAX_SAVE_SLOTS; i++) {
      try {
        const raw = localStorage.getItem(CONFIG.META.SAVE_KEY_PREFIX + i);
        if (raw) {
          const parsed = JSON.parse(raw);
          slots.push({ slot: i, exists: true, day: parsed.data.day, balance: parsed.data.balance, tickets: parsed.data.tickets, savedAt: parsed.savedAt });
        } else {
          slots.push({ slot: i, exists: false });
        }
      } catch (_) {
        slots.push({ slot: i, exists: false });
      }
    }
    return slots;
  }

  loadSettings() {
    try {
      const raw = localStorage.getItem('sharks_paradise_settings');
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...CONFIG.DEFAULT_SETTINGS,
          ...parsed,
          keybinds: { ...CONFIG.DEFAULT_SETTINGS.keybinds, ...(parsed.keybinds || {}) },
        };
      }
    } catch (_) {}
    return structuredClone(CONFIG.DEFAULT_SETTINGS);
  }

  saveSettings() {
    try {
      localStorage.setItem('sharks_paradise_settings', JSON.stringify(this.settings));
    } catch (_) {}
    this.emit('settingsChanged', this.settings);
  }
}
