import { CONFIG } from './config.js';
import { SeededRNG, generateDaySeed } from './rng.js';

const SHARED_KEYS = [
  'phase',
  'day',
  'floor',
  'daySeed',
  'rules',
  'balance',
  'dayStartBalance',
  'quota',
  'tickets',
  'timerRemaining',
  'timerEndsAt',
  'timerRunning',
  'phoneAnswered',
  'sketchyCollected',
  'challenge',
  'challengeRerolls',
  'shopRerolls',
  'shopStock',
  'purchasedForElevator',
  'floorLayout',
  'floorTableOrder',
  'winStreak',
  'pnlHistory',
  'lastSummary',
  'taserMachines',
  'goldenChipMachine',
  'machineStates',
  'playerStats',
];

/**
 * Central Game State Store (Host-Authoritative Multiplayer + Local Player State).
 * Shared state is mutated ONLY when isAuthority() is true (offline or host).
 * Local state (position, camera, heldItem, inventory, cosmetics, bodyParts, settings, language)
 * is owned by each player and never overwritten by host snapshots.
 */
export class GameState {
  constructor() {
    this.listeners = new Map();
    this.activeSlot = 0;
    this.authorityRole = 'offline'; // 'offline' | 'host' | 'client'
    this._applyingSnapshot = false;
    this.settings = this.loadSettings();
    this.resetRun();
  }

  setAuthorityRole(role) {
    this.authorityRole = role || 'offline';
  }

  isAuthority() {
    return this.authorityRole !== 'client';
  }

  assertAuthority(actionName) {
    if (this._applyingSnapshot || this.isAuthority()) return true;
    console.error(`[AuthorityViolation] Guest attempted to mutate shared state directly via "${actionName}"`);
    return false;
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
    if (!this.assertAuthority('resetRun')) return;
    const rules = { ...CONFIG.DEFAULT_RULES, ...customRules };
    const day = 1;
    const daySeed = generateDaySeed(day);
    const rng = new SeededRNG(daySeed);

    this.data = {
      // --- Shared state (host-authoritative) ---
      phase: 'lobby', // 'lobby' | 'elevator' | 'casino' | 'summary' | 'punishment' | 'day13'
      day,
      floor: 1,
      daySeed,
      rules,
      balance: rules.startingMoney,
      dayStartBalance: rules.startingMoney,
      quota: this.computeQuota(day, rules.difficulty, 0),
      tickets: rules.startingTickets,
      timerRemaining: rules.timerSeconds,
      timerEndsAt: 0,
      timerRunning: false,
      phoneAnswered: false,
      sketchyCollected: false,
      challenge: null,
      challengeRerolls: 0,
      shopRerolls: 0,
      shopStock: [],
      purchasedForElevator: [],
      floorLayout: [],
      floorTableOrder: [],
      winStreak: 0,
      pnlHistory: [{ label: 'Start', balance: rules.startingMoney, time: 0 }],
      lastSummary: null,
      taserMachines: [],
      goldenChipMachine: null,
      machineStates: {},
      playerStats: {},

      // --- Local state (per-player, never overwritten by snapshots) ---
      inCardboardBox: false,
      inventory: [],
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
    };

    this.rollShopStock(rng.fork('shop'));
    this.rollChallenge(rng.fork('challenge'));
    this.rollFloorLayout(rng.fork('layout'), 1);
    this.resetDailyMachineStates();
    this.saveSlot(this.activeSlot);
    this.emit('phaseChanged', 'lobby');
    this.emit('stateChanged', this.data);
  }

  getSharedSnapshot() {
    const snap = { serverTime: Date.now() };
    for (const k of SHARED_KEYS) {
      const val = this.data[k];
      snap[k] = val === undefined ? null : JSON.parse(JSON.stringify(val));
    }
    return snap;
  }

  applySharedSnapshot(snapshot, { forceRewind = false, timeRewind = false } = {}) {
    if (!snapshot || typeof snapshot !== 'object') return;
    const prevPhase = this.data.phase;
    const prevSeed = this.data.daySeed;
    const prevFloor = this.data.floor;
    const prevLayoutStr = JSON.stringify(this.data.floorLayout || []);
    const prevBal = this.data.balance;
    const prevTickets = this.data.tickets;
    const prevShopStr = JSON.stringify(this.data.shopStock || []);
    const prevSummaryKey = JSON.stringify(
      this.data.lastSummary ? [this.data.lastSummary.day, this.data.lastSummary.reason, this.data.lastSummary.met] : null
    );
    const prevModsKey = JSON.stringify([this.data.taserMachines || [], this.data.goldenChipMachine || null]);
    const prevMachStatesKey = JSON.stringify(this.data.machineStates || {});
    const prevStatsKey = JSON.stringify(this.data.playerStats || {});

    this._applyingSnapshot = true;
    try {
      for (const k of SHARED_KEYS) {
        if (k in snapshot && snapshot[k] !== undefined) {
          this.data[k] = JSON.parse(JSON.stringify(snapshot[k]));
        }
      }
    } finally {
      this._applyingSnapshot = false;
    }

    const layoutChanged =
      prevSeed !== this.data.daySeed ||
      prevFloor !== this.data.floor ||
      prevLayoutStr !== JSON.stringify(this.data.floorLayout || []);
    const nextSummaryKey = JSON.stringify(
      this.data.lastSummary ? [this.data.lastSummary.day, this.data.lastSummary.reason, this.data.lastSummary.met] : null
    );
    const nextModsKey = JSON.stringify([this.data.taserMachines || [], this.data.goldenChipMachine || null]);
    const nextMachStatesKey = JSON.stringify(this.data.machineStates || {});
    const nextStatsKey = JSON.stringify(this.data.playerStats || {});

    if (prevBal !== this.data.balance) {
      this.emit('balanceChanged', { balance: this.data.balance, delta: this.data.balance - prevBal });
    }
    if (prevTickets !== this.data.tickets) {
      this.emit('ticketsChanged', { tickets: this.data.tickets, delta: this.data.tickets - prevTickets });
    }
    if (prevShopStr !== JSON.stringify(this.data.shopStock || [])) {
      this.emit('shopChanged', this.data.shopStock);
    }
    if (prevModsKey !== nextModsKey) {
      this.emit('machineModifiersChanged', {
        taserMachines: this.data.taserMachines || [],
        goldenChipMachine: this.data.goldenChipMachine || null,
      });
    }
    if (layoutChanged) {
      this.emit('layoutChanged', { daySeed: this.data.daySeed, floorLayout: this.data.floorLayout });
    }
    if (prevMachStatesKey !== nextMachStatesKey) {
      this.emit('machineStatesChanged', this.data.machineStates || {});
    }
    if (prevStatsKey !== nextStatsKey) {
      this.emit('playerStatsChanged', this.data.playerStats || {});
    }
    if (prevPhase !== this.data.phase || (forceRewind && !timeRewind)) {
      this.emit('phaseChanged', this.data.phase);
    }
    if (
      (this.data.phase === 'summary' || this.data.phase === 'punishment') &&
      this.data.lastSummary &&
      (prevPhase !== this.data.phase || nextSummaryKey !== prevSummaryKey)
    ) {
      this.emit('daySettled', this.data.lastSummary);
    }
    this.emit('stateChanged', this.data);
  }

  applyAuthoritativeBank({ bank, tickets, delta = 0, ticketDelta = 0, reason = null, byPlayer = null } = {}) {
    this._applyingSnapshot = true;
    try {
      if (typeof bank === 'number') this.data.balance = Math.max(0, Math.round(bank));
      if (typeof tickets === 'number') this.data.tickets = Math.max(0, Math.round(tickets));
    } finally {
      this._applyingSnapshot = false;
    }
    this.emit('balanceChanged', { balance: this.data.balance, delta, reason, byPlayer });
    this.emit('ticketsChanged', { tickets: this.data.tickets, delta: ticketDelta, reason, byPlayer });
    this.emit('stateChanged', this.data);
  }

  applyAuthoritativePlayerStats(stats) {
    if (!stats || typeof stats !== 'object') return;
    this._applyingSnapshot = true;
    try {
      this.data.playerStats = JSON.parse(JSON.stringify(stats));
    } finally {
      this._applyingSnapshot = false;
    }
    this.emit('playerStatsChanged', this.data.playerStats);
    this.emit('stateChanged', this.data);
  }

  normalizeStatsId(playerId) {
    return (!playerId || playerId === 'local' || playerId === 'host') ? 'host' : String(playerId);
  }

  ensurePlayerStats(playerId, playerName = 'Player', mergeByName = false) {
    if (!this.assertAuthority('ensurePlayerStats')) return null;
    if (!this.data.playerStats || typeof this.data.playerStats !== 'object') {
      this.data.playerStats = {};
    }
    const id = this.normalizeStatsId(playerId);
    const cleanName = (playerName || 'Player').trim().slice(0, 14) || 'Player';

    if (mergeByName && id !== 'host') {
      for (const [oldId, oldRec] of Object.entries(this.data.playerStats)) {
        if (oldId !== id && oldId !== 'host' && oldRec && oldRec.name === cleanName) {
          this.data.playerStats[id] = {
            ...oldRec,
            id,
            name: cleanName,
          };
          delete this.data.playerStats[oldId];
          break;
        }
      }
    }

    if (!this.data.playerStats[id]) {
      this.data.playerStats[id] = {
        id,
        name: cleanName,
        dayBets: 0,
        dayWagered: 0,
        dayWon: 0,
        dayNet: 0,
        runBets: 0,
        runWagered: 0,
        runWon: 0,
        runNet: 0,
      };
    } else if (playerName) {
      this.data.playerStats[id].name = cleanName;
    }
    return this.data.playerStats[id];
  }

  resetDailyPlayerStats() {
    if (!this.assertAuthority('resetDailyPlayerStats')) return;
    if (!this.data.playerStats || typeof this.data.playerStats !== 'object') {
      this.data.playerStats = {};
      return;
    }
    for (const rec of Object.values(this.data.playerStats)) {
      if (!rec) continue;
      rec.dayBets = 0;
      rec.dayWagered = 0;
      rec.dayWon = 0;
      rec.dayNet = 0;
    }
    this.emit('playerStatsChanged', this.data.playerStats);
  }

  recordPlayerWager(playerId, playerName, amount, { isNewBet = true } = {}) {
    if (!this.assertAuthority('recordPlayerWager')) return;
    const rec = this.ensurePlayerStats(playerId, playerName);
    if (!rec) return;
    const w = Math.max(0, Math.round(amount || 0));
    if (isNewBet) {
      rec.dayBets += 1;
      rec.runBets += 1;
    }
    rec.dayWagered += w;
    rec.runWagered += w;
    rec.dayNet = rec.dayWon - rec.dayWagered;
    rec.runNet = rec.runWon - rec.runWagered;
    this.emit('playerStatsChanged', this.data.playerStats);
    this.emit('stateChanged', this.data);
  }

  recordPlayerPayout(playerId, playerName, payout) {
    if (!this.assertAuthority('recordPlayerPayout')) return;
    const rec = this.ensurePlayerStats(playerId, playerName);
    if (!rec) return;
    const p = Math.max(0, Math.round(payout || 0));
    rec.dayWon += p;
    rec.runWon += p;
    rec.dayNet = rec.dayWon - rec.dayWagered;
    rec.runNet = rec.runWon - rec.runWagered;
    this.emit('playerStatsChanged', this.data.playerStats);
    this.emit('stateChanged', this.data);
  }

  resetDailyMachineStates() {
    if (!this.assertAuthority('resetDailyMachineStates')) return;
    const minBet = this.getFloorConfig()?.minBet || 50;
    const next = {};
    for (const item of this.data.floorLayout || []) {
      next[item.machineId] = { savedBet: minBet, choice: null };
    }
    this.data.machineStates = next;
    this.emit('machineStatesReset', next);
    this.emit('machineStatesChanged', next);
  }

  setMachineSavedBet(machineId, savedBet) {
    if (!this.assertAuthority('setMachineSavedBet')) return;
    if (!this.data.machineStates || typeof this.data.machineStates !== 'object') {
      this.data.machineStates = {};
    }
    const prev = this.data.machineStates[machineId] || { choice: null };
    this.data.machineStates[machineId] = {
      ...prev,
      savedBet: Math.max(0, Math.round(savedBet || 0)),
    };
    this.emit('stateChanged', this.data);
  }

  setMachineChoice(machineId, choice) {
    if (!this.assertAuthority('setMachineChoice')) return;
    if (!this.data.machineStates || typeof this.data.machineStates !== 'object') {
      this.data.machineStates = {};
    }
    const minBet = this.getFloorConfig()?.minBet || 50;
    const prev = this.data.machineStates[machineId] || { savedBet: minBet };
    this.data.machineStates[machineId] = {
      ...prev,
      choice: choice === undefined ? null : JSON.parse(JSON.stringify(choice)),
    };
    this.emit('stateChanged', this.data);
  }

  applyTimeMachineRewind({ day, balance, timerRemaining, pnlHistory, playerStats }) {
    if (!this.assertAuthority('applyTimeMachineRewind')) return;
    const prevBal = this.data.balance;
    const crossedDay = typeof day === 'number' && day !== this.data.day;
    if (crossedDay) {
      this.data.day = day;
      this.data.floor = Math.min(CONFIG.CAMPAIGN.TOTAL_FLOORS, Math.ceil(this.data.day / CONFIG.CAMPAIGN.DAYS_PER_FLOOR));
      this.data.taserMachines = [];
      this.data.goldenChipMachine = null;
    }
    this.data.balance = Math.max(0, Math.round(balance));
    this.data.timerRemaining = Math.max(0, timerRemaining);
    if (this.data.timerRunning) {
      this.data.timerEndsAt = Date.now() + this.data.timerRemaining * 1000;
    }
    if (Array.isArray(pnlHistory)) {
      this.data.pnlHistory = pnlHistory.slice();
    }
    if (playerStats && typeof playerStats === 'object') {
      this.data.playerStats = JSON.parse(JSON.stringify(playerStats));
      this.emit('playerStatsChanged', this.data.playerStats);
    }
    if (crossedDay) {
      this.resetDailyMachineStates();
    }
    this.emit('balanceChanged', { balance: this.data.balance, delta: this.data.balance - prevBal, reason: 'Time Machine' });
    this.emit('stateChanged', this.data);
  }

  setTimerRemainingForDebug(seconds) {
    if (!this.assertAuthority('setTimerRemainingForDebug')) return;
    this.data.timerRemaining = Math.max(0, Number(seconds) || 0);
    if (this.data.timerRunning) {
      this.data.timerEndsAt = Date.now() + this.data.timerRemaining * 1000;
    }
    this.emit('stateChanged', this.data);
  }

  computeChecksum() {
    const fields = {
      phase: this.data.phase,
      day: this.data.day,
      daySeed: this.data.daySeed,
      balance: Math.round(this.data.balance || 0),
      tickets: Math.round(this.data.tickets || 0),
      timerEndsAt: Math.round(this.data.timerEndsAt || 0),
    };
    const str = `${fields.phase}|${fields.day}|${fields.daySeed}|${fields.balance}|${fields.tickets}|${fields.timerEndsAt}`;
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return { hash: (h >>> 0).toString(16).padStart(8, '0'), fields };
  }

  getFloorConfig() {
    return CONFIG.FLOORS[Math.min(this.data.floor - 1, CONFIG.FLOORS.length - 1)];
  }

  rollShopStock(rngInstance) {
    if (!this.assertAuthority('rollShopStock')) return;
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
    if (!this.assertAuthority('rollChallenge')) return;
    const rng = rngInstance || new SeededRNG(`${this.data.daySeed}::challenge::${this.data.challengeRerolls}`);
    const pool = CONFIG.CHALLENGES.filter((c) => c.floor <= this.data.floor);
    const currentId = this.data.challenge?.id;
    const candidates = pool.length > 1 ? pool.filter((c) => c.id !== currentId) : pool;
    const picked = rng.pick(candidates);
    this.data.challenge = { ...picked, completed: false };
    this.emit('stateChanged', this.data);
  }

  /**
   * Scales floor layout with room player count N:
   * - At least max(12, 2*N + 4) machines on every floor
   * - Every game available on the floor gets at least max(2, ceil(N / 2)) copies
   * - Unique machineId per copy: e.g. roulette_1, roulette_2
   */
  rollFloorLayout(rngInstance, playerCount = 1) {
    if (!this.assertAuthority('rollFloorLayout')) return;
    const n = Math.max(1, Math.min(6, playerCount || 1));
    const rng = rngInstance || new SeededRNG(`${this.data.daySeed}::layout::n${n}`);
    const f = this.data.floor;
    const f1 = CONFIG.FLOORS[0].tables;
    const f2 = CONFIG.FLOORS[1].tables;
    const f3 = CONFIG.FLOORS[2].tables;

    const copiesPerGame = Math.max(2, Math.ceil(n / 2));
    const minTotal = Math.max(12, 2 * n + 4);

    let gamePool;
    if (f === 1) {
      gamePool = rng.shuffle(f1);
    } else if (f === 2) {
      gamePool = rng.shuffle(f2);
    } else if (f === 3) {
      const extras = rng.shuffle([...f1, ...f2]).slice(0, 2);
      gamePool = rng.shuffle([...f3, ...extras]);
    } else {
      const allGames = rng.shuffle([...f1, ...f2, ...f3]);
      const neededGames = Math.max(6, Math.ceil(minTotal / copiesPerGame));
      gamePool = allGames.slice(0, Math.min(allGames.length, neededGames));
    }

    const layout = [];
    for (const gameId of gamePool) {
      for (let c = 1; c <= copiesPerGame; c++) {
        layout.push({
          machineId: `${gameId}_${c}`,
          gameId,
          copyIndex: c,
        });
      }
    }

    // Ensure total >= minTotal by adding extra copies if ever needed
    let extraIdx = 0;
    const copyCounter = new Map();
    for (const item of layout) {
      copyCounter.set(item.gameId, Math.max(copyCounter.get(item.gameId) || 0, item.copyIndex));
    }
    while (layout.length < minTotal) {
      const g = gamePool[extraIdx % gamePool.length];
      const nextCopy = (copyCounter.get(g) || 0) + 1;
      copyCounter.set(g, nextCopy);
      layout.push({ machineId: `${g}_${nextCopy}`, gameId: g, copyIndex: nextCopy });
      extraIdx++;
    }

    this.data.floorLayout = rng.shuffle(layout);
    this.data.floorTableOrder = this.data.floorLayout.map((m) => m.gameId);
    this.emit('layoutChanged', { daySeed: this.data.daySeed, floorLayout: this.data.floorLayout });
  }

  flipFinalCoin() {
    const rng = new SeededRNG(`${this.data.daySeed}::day13_coin`);
    return rng.next() < 0.5;
  }

  jumpToFloorForDebug(floorNum, playerCount = 1) {
    if (!this.assertAuthority('jumpToFloorForDebug')) return;
    const f = Math.max(1, Math.min(4, floorNum));
    this.data.floor = f;
    this.data.day = (f - 1) * 3 + 1;
    this.data.quota = this.computeQuota(this.data.day, this.data.rules.difficulty, 0);
    const fc = this.getFloorConfig();
    if (this.data.balance < fc.minBet * 4) this.data.balance = fc.minBet * 10;
    this.rollFloorLayout(null, playerCount);
    this.enterCasino();
  }

  jumpToDay13ForDebug() {
    if (!this.assertAuthority('jumpToDay13ForDebug')) return;
    this.data.day = CONFIG.CAMPAIGN.FINAL_DAY;
    this.data.floor = 4;
    this.data.phase = 'day13';
    this.data.timerRunning = false;
    this.data.timerEndsAt = 0;
    if (this.data.balance < CONFIG.CAMPAIGN.FINAL_DEBT) this.data.balance = CONFIG.CAMPAIGN.FINAL_DEBT;
    this.emit('phaseChanged', 'day13');
    this.emit('stateChanged', this.data);
  }

  addBalance(delta, reason = null, byPlayer = null) {
    if (!this.assertAuthority('addBalance')) return;
    this.data.balance = Math.max(0, Math.round(this.data.balance + delta));
    if (reason) {
      const elapsed = Math.max(0, Math.round(this.data.rules.timerSeconds - this.data.timerRemaining));
      this.data.pnlHistory.push({ label: reason, balance: this.data.balance, time: elapsed });
    }
    this.emit('balanceChanged', { balance: this.data.balance, delta, reason, byPlayer });
    this.emit('stateChanged', this.data);
  }

  addTickets(delta, reason = null, byPlayer = null) {
    if (!this.assertAuthority('addTickets')) return;
    this.data.tickets = Math.max(0, Math.round(this.data.tickets + delta));
    this.emit('ticketsChanged', { tickets: this.data.tickets, delta, reason, byPlayer });
    this.emit('stateChanged', this.data);
  }

  recordBetOutcome({ gameId, bet, payout, won, isAllIn, mult = 0, extra = null }) {
    if (!this.assertAuthority('recordBetOutcome')) return;
    if (won) this.data.winStreak++;
    else if (payout < bet) this.data.winStreak = 0;

    const ch = this.data.challenge;
    if (ch && !ch.completed) {
      let done = false;
      if (ch.id === 'big_bet' && bet >= 500) done = true;
      if (ch.id === 'win_streak' && this.data.winStreak >= 3) done = true;
      if (ch.id === 'duck_winner' && gameId === 'duck_race' && won) done = true;
      if (ch.id === 'all_in_win' && isAllIn && won) done = true;
      if (ch.id === 'plinko_edge' && gameId === 'plinko' && mult >= 2) done = true;
      if (ch.id === 'crash_2x' && gameId === 'crash' && won && mult >= 2) done = true;
      if (ch.id === 'dragon_3' && gameId === 'dragon_tower' && won && (extra?.clearedRows || 0) >= 3) done = true;
      if (done) {
        ch.completed = true;
        this.addTickets(ch.rewardTickets, 'Challenge');
        this.emit('challengeCompleted', ch);
      }
    }
    this.emit('stateChanged', this.data);
  }

  // ---- Local-only state mutators (allowed on any client) ----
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

  // ---- Shared Day Loop Phase Transitions (Host-only) ----
  answerPhone() {
    if (!this.assertAuthority('answerPhone')) return;
    this.data.phoneAnswered = true;
    this.emit('stateChanged', this.data);
  }

  enterElevator() {
    if (!this.assertAuthority('enterElevator')) return;
    this.data.phase = 'elevator';
    this.data.sketchyCollected = false;
    this.data.heldItem = null;
    this.data.timerEndsAt = 0;
    this.data.timerRunning = false;
    this.emit('heldItemChanged', null);
    this.emit('phaseChanged', 'elevator');
    this.emit('stateChanged', this.data);
  }

  collectFromSketchy() {
    if (!this.assertAuthority('collectFromSketchy')) return [];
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

  enterCasino(playerCount = 1) {
    if (!this.assertAuthority('enterCasino')) return;
    if (!this.data.floorLayout || this.data.floorLayout.length < Math.max(12, 2 * playerCount + 4)) {
      this.rollFloorLayout(null, playerCount);
    }
    this.data.phase = 'casino';
    this.data.timerRemaining = this.data.rules.timerSeconds;
    this.data.timerRunning = this.data.rules.timerEnabled;
    this.data.timerEndsAt = this.data.rules.timerEnabled ? (Date.now() + this.data.rules.timerSeconds * 1000) : 0;
    this.data.dayStartBalance = this.data.balance;
    this.data.winStreak = 0;
    this.data.taserMachines = [];
    this.data.goldenChipMachine = null;
    this.data.pnlHistory = [{ label: 'Floor Open', balance: this.data.balance, time: 0 }];
    this.resetDailyPlayerStats();
    this.resetDailyMachineStates();
    this.emit('phaseChanged', 'casino');
    this.emit('stateChanged', this.data);
  }

  settleDay(reason = 'timer') {
    if (!this.assertAuthority('settleDay')) return null;
    if (this.data.phase !== 'casino') return null;
    this.data.timerRunning = false;
    this.data.timerEndsAt = 0;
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
      this.addTickets(baseTickets + bonusTickets, 'Quota Clear');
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
      dayStartBalance: this.data.dayStartBalance ?? balance,
      pnlHistory: this.data.pnlHistory.slice(),
      playerStats: JSON.parse(JSON.stringify(this.data.playerStats || {})),
    };

    this.data.lastSummary = summary;
    this.data.phase = met ? 'summary' : 'punishment';
    this.emit('daySettled', summary);
    this.emit('phaseChanged', this.data.phase);
    this.emit('stateChanged', this.data);
    return summary;
  }

  advanceToNextDay(playerCount = 1) {
    if (!this.assertAuthority('advanceToNextDay')) return;
    const prevExcess = this.data.lastSummary?.excessAmount || 0;
    this.data.day += 1;
    if (this.data.day >= CONFIG.CAMPAIGN.FINAL_DAY && !this.data.rules.endlessMode) {
      this.data.floor = 4;
      this.data.phase = 'day13';
      this.data.timerRunning = false;
      this.data.timerEndsAt = 0;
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
    this.data.timerEndsAt = 0;
    this.data.phase = 'lobby';
    this.data.inCardboardBox = false;
    this.data.phoneAnswered = false;
    this.data.sketchyCollected = false;
    this.data.shopRerolls = 0;
    this.data.challengeRerolls = 0;
    this.data.heldItem = null;
    this.data.taserMachines = [];
    this.data.goldenChipMachine = null;

    this.rollShopStock(rng.fork('shop'));
    this.rollChallenge(rng.fork('challenge'));
    this.rollFloorLayout(rng.fork('layout'), playerCount);
    this.resetDailyPlayerStats();
    this.resetDailyMachineStates();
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
    if (!this.assertAuthority('loadSlot')) return false;
    try {
      const raw = localStorage.getItem(CONFIG.META.SAVE_KEY_PREFIX + slotIndex);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed?.data) return false;
      this.activeSlot = slotIndex;
      this.data = parsed.data;
      if (!this.data.machineStates || typeof this.data.machineStates !== 'object') {
        this.data.machineStates = {};
      }
      if (!this.data.playerStats || typeof this.data.playerStats !== 'object') {
        this.data.playerStats = {};
      }
      if (!Array.isArray(this.data.floorLayout) || this.data.floorLayout.length < 12) {
        this.rollFloorLayout(null, 1);
      }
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
