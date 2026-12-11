/**
 * Shark's Paradise — Central Configuration Module (Phase U1)
 * Every tunable number, 12-day quota curve, 16-table rules & RTP bounds, item tuning, graphics presets, and [VERIFY] value lives here.
 */
export const CONFIG = {
  META: {
    TITLE: "Shark's Paradise",
    VERSION: '2.0.0-U2.1',
    SAVE_KEY_PREFIX: 'sharks_paradise_slot_',
    MAX_SAVE_SLOTS: 3,
  },

  RENDER: {
    TONE_MAPPING_EXPOSURE: 0.85,
    SCENE_ENV_INTENSITY: 0.42,
    ENV_MAP_INTENSITY_DEFAULT: 0.36,
    ENV_MAP_INTENSITY_METAL: 0.72,
    BLOOM_THRESHOLD: 1.05,
    BLOOM_STRENGTH: 0.36,
    BLOOM_RADIUS: 0.22,
    EMISSIVE_INTENSITY_NEON: 1.45,
    EMISSIVE_INTENSITY_SIGN: 0.55,
    EMISSIVE_INTENSITY_BULB: 1.35,
    SUN_INTENSITY: 1.02,
    HEMI_INTENSITY: 0.62,
    POINT_LIGHT_SCALE: 0.60,
    ROUGHNESS: {
      felt: 0.92,
      carpet: 0.95,
      fabric: 0.86,
      painted: 0.76,
      wood: 0.48,
      plastic: 0.50,
      marble: 0.44,
      leather: 0.62,
      brushedSteel: 0.32,
      gold: 0.24,
      chrome: 0.18,
    },
  },

  MOVEMENT: {
    ACCEL_GROUND: 34.0,
    DECEL_GROUND: 24.0,
    ACCEL_AIR: 11.0,
    BOB_STRIDE_WALK: 1.95,
    BOB_STRIDE_SPRINT: 2.35,
    BOB_STRIDE_CROUCH: 1.45,
    BOB_AMP_Y_WALK: 0.015,
    BOB_AMP_X_WALK: 0.008,
    BOB_AMP_Y_SPRINT: 0.025,
    BOB_AMP_X_SPRINT: 0.014,
    BOB_AMP_Y_CROUCH: 0.008,
    BOB_AMP_X_CROUCH: 0.004,
    BOB_FADE_SPEED: 6.5,
    STRAFE_ROLL_DEG: 0.8,
    LAND_DIP_MAX: 0.075,
    LAND_SPRING_STIFFNESS: 105.0,
    LAND_SPRING_DAMPING: 17.5,
    VIEWMODEL_LAG_SPEED: 10.0,
  },

  GRAPHICS_PRESETS: {
    low:    { labelKey: 'settings.presetLow',    maxDpr: 1.0, shadows: false, shadowMapSize: 512,  postfx: false, bloom: false, sao: false },
    medium: { labelKey: 'settings.presetMedium', maxDpr: 1.5, shadows: true,  shadowMapSize: 1024, postfx: true,  bloom: true,  sao: false },
    high:   { labelKey: 'settings.presetHigh',   maxDpr: 2.0, shadows: true,  shadowMapSize: 2048, postfx: true,  bloom: true,  sao: true  },
  },

  DIFFICULTIES: {
    easy:   { label: 'Easy',   quotaGrowthMult: 0.85 }, // [VERIFY]
    normal: { label: 'Normal', quotaGrowthMult: 1.00 },
    hard:   { label: 'Hard',   quotaGrowthMult: 1.25 }, // [VERIFY]
  },

  DEFAULT_RULES: {
    timerEnabled: true,
    timerSeconds: 300,
    difficulty: 'normal',
    startingMoney: 1000,
    startingTickets: 6, // [VERIFY]
    endlessMode: false,
  },

  CAMPAIGN: {
    DAYS_PER_FLOOR: 3,
    TOTAL_FLOORS: 4,
    FINAL_DAY: 13,
    FINAL_DEBT: 14000000, // [VERIFY: total debt amount on Day 13]
    ENDLESS_GROWTH_MULT: 2.2, // [VERIFY]
    BASE_QUOTAS: [
      1200, 1600, 2400,         // Floor 1 (Days 1-3)
      4100, 7800, 16000,        // Floor 2 (Days 4-6)
      37000, 96000, 290000,     // Floor 3 (Days 7-9)
      960000, 3500000, 14000000 // Floor 4 (Days 10-12)
    ],
    EXCESS_CARRY_FACTOR: 0.5, // [VERIFY]
    EXCESS_BREAKPOINTS: [
      { ratio: 1.10, bonusTickets: 1 }, // [VERIFY]
      { ratio: 1.50, bonusTickets: 2 }, // [VERIFY]
      { ratio: 2.00, bonusTickets: 4 }, // [VERIFY]
      { ratio: 3.00, bonusTickets: 6 }, // [VERIFY]
    ],
    BASE_CLEAR_TICKETS: 3, // [VERIFY]
    WARNING_TIMER_SECONDS: 30,
  },

  FLOORS: [
    {
      floor: 1,
      name: 'Neon Boardwalk', // [VERIFY]
      bgHex: 0x1a103c,
      floorHex: 0x311042,
      wallHex: 0x1e1b4b,
      accentHex: 0xec4899,
      minBet: 50,             // [VERIFY]
      maxBet: 1000,           // [VERIFY]
      tables: ['roulette', 'wheel_of_fortune', 'duck_race', 'blackjack', 'slots', 'street_craps'],
      tablesPerDay: 6,
    },
    {
      floor: 2,
      name: 'Frostbite Lounge', // [VERIFY]
      bgHex: 0x082f49,
      floorHex: 0x0c4a6e,
      wallHex: 0x0f172a,
      accentHex: 0x38bdf8,
      minBet: 250,              // [VERIFY]
      maxBet: 10000,            // [VERIFY]
      tables: ['penguin_cross', 'crash', 'hilo', 'keno', 'plinko', 'money_wheel'],
      tablesPerDay: 6,
    },
    {
      floor: 3,
      name: 'Imperial Vault', // [VERIFY]
      bgHex: 0x2b0a0e,
      floorHex: 0x450a0a,
      wallHex: 0x1c1917,
      accentHex: 0xfacc15,
      minBet: 2500,           // [VERIFY]
      maxBet: 150000,         // [VERIFY]
      tables: ['dragon_tower', 'poker_1p', 'mine_sweeper', 'baccarat'],
      tablesPerDay: 6,
    },
    {
      floor: 4,
      name: 'Apex Penthouse', // [VERIFY]
      bgHex: 0x09090b,
      floorHex: 0x18181b,
      wallHex: 0x27272a,
      accentHex: 0xf59e0b,
      minBet: 25000,          // [VERIFY]
      maxBet: 5000000,        // [VERIFY]
      tables: [],             // Reuses all 16 games at Floor 4 limits
      tablesPerDay: 6,
    },
  ],

  GAMES: {
    SELF_TEST_ROUNDS: 100000,
    ROULETTE: {
      name: 'Roulette',
      wheelSize: 37,
      redNumbers: [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36],
      payouts: { red: 2.0, black: 2.0, odd: 2.0, even: 2.0, low: 2.0, high: 2.0, dozen: 3.0, single: 36.0 },
      rtpRange: [0.955, 0.990],
    },
    WHEEL_OF_FORTUNE: {
      name: 'Wheel of Fortune',
      segments: [
        { id: '8x',   label: '8×',   weight: 1, mult: 8.0, color: '#eab308' },
        { id: '4x',   label: '4×',   weight: 1, mult: 4.0, color: '#9333ea' },
        { id: '2x',   label: '2×',   weight: 2, mult: 2.0, color: '#d97706' },
        { id: '1.5x', label: '1.5×', weight: 2, mult: 1.5, color: '#16a34a' },
        { id: '0.5x', label: '0.5×', weight: 7, mult: 0.5, color: '#0284c7' },
        { id: '0.1x', label: '0.1×', weight: 7, mult: 0.1, color: '#475569' },
        { id: '0x',   label: '0×',   weight: 4, mult: 0.0, color: '#1e293b' },
      ],
      rtpRange: [0.92, 1.00],
    },
    DUCK_RACE: {
      name: 'Duck Race',
      ducks: [
        { id: 0, name: 'Quackzilla',  color: '#facc15', hex: 0xfacc15 },
        { id: 1, name: 'Sir Waddles', color: '#38bdf8', hex: 0x38bdf8 },
        { id: 2, name: 'Nugget',      color: '#f472b6', hex: 0xf472b6 },
        { id: 3, name: 'Turbo Bill',  color: '#4ade80', hex: 0x4ade80 },
      ],
      winMultiplier: 3.85,
      rtpRange: [0.945, 0.980],
    },
    BLACKJACK: {
      name: 'Blackjack',
      blackjackMultiplier: 2.5,
      winMultiplier: 2.0,
      pushMultiplier: 1.0,
      dealerStandSoft17: true,
      rtpRange: [0.955, 1.010],
    },
    SLOTS: {
      name: 'Egyptian Slots',
      symbols: [
        { id: 'eye',     icon: '👁️', name: 'Eye',          weight: 30, twoMult: 0.65, threeMult: 2.0 },
        { id: 'ankh',    icon: '☥',  name: 'Ankh',         weight: 26, twoMult: 1.25, threeMult: 3.0 },
        { id: 'beetle',  icon: '🪲', name: 'Beetle',       weight: 23, twoMult: 1.70, threeMult: 4.5 },
        { id: 'lotus',   icon: '🪷', name: 'Lotus Flower', weight: 21, twoMult: 2.20, threeMult: 10.0 },
      ],
      rtpRange: [0.92, 1.02],
    },
    STREET_CRAPS: {
      name: 'Street Craps',
      winMultiplier: 2.0,
      pushMultiplier: 0.5, // [VERIFY]
      comeOutWin: [7, 11],
      comeOutLose: [2, 3],
      comeOutRefund: [12], // [VERIFY]
      rtpRange: [0.980, 1.010],
    },
    PENGUIN_CROSS: {
      name: 'Penguin Cross',
      safeChance: 0.78,
      maxSteps: 6,
      houseEdge: 0.03,
      rtpRange: [0.94, 0.99],
    },
    CRASH: {
      name: 'Crash',
      houseEdge: 0.03,
      maxMultiplier: 100.0,
      rtpRange: [0.94, 0.99],
    },
    HILO: {
      name: 'HiLo',
      houseEdge: 0.03,
      minDial: 5,
      maxDial: 95,
      rtpRange: [0.94, 0.99],
    },
    KENO: {
      name: 'Keno',
      gridSize: 25,
      drawCount: 8,
      maxPicks: 6,
      paytables: {
        1: [0, 3.0],
        2: [0, 0.5, 6.5],
        3: [0, 0.25, 2.2, 16.0],
        4: [0, 0, 1.2, 6.0, 35.0],
        5: [0, 0, 0.7, 3.2, 14.0, 75.0],
        6: [0, 0, 0.4, 1.8, 7.5, 32.0, 140.0],
      },
      rtpRange: [0.85, 1.04],
    },
    PLINKO: {
      name: 'Plinko',
      rows: 8,
      multipliers: [24.0, 3.2, 1.4, 0.5, 0.25, 0.5, 1.4, 3.2, 24.0],
      rtpRange: [0.93, 1.02],
    },
    MONEY_WHEEL: {
      name: 'Money Wheel',
      colors: [
        { id: 'green',  label: 'Green',  weight: 10, mult: 2.0,  color: '#22c55e' },
        { id: 'blue',   label: 'Blue',   weight: 6,  mult: 3.3,  color: '#3b82f6' },
        { id: 'orange', label: 'Orange', weight: 3,  mult: 6.7,  color: '#f97316' },
        { id: 'gold',   label: 'Gold',   weight: 2,  mult: 10.0, color: '#facc15' },
      ],
      rtpRange: [0.90, 1.00],
    },
    DRAGON_TOWER: {
      name: 'Dragon Tower',
      levels: 5,
      tilesPerLevel: 3,
      houseEdge: 0.03,
      rtpRange: [0.93, 0.99],
    },
    POKER_1P: {
      name: '1P Poker',
      handSize: 4, // [VERIFY: guides say first deal is 4 cards]
      payouts: {
        none: 0,
        pair: 1.2,
        two_pair: 3.0,
        three_kind: 5.5,
        straight: 8.0,
        flush: 10.0,
        four_kind: 40.0,
        straight_flush: 60.0,
      },
      rtpRange: [0.88, 1.05],
    },
    MINE_SWEEPER: {
      name: 'Mine Sweeper',
      gridSize: 25,
      mineOptions: [3, 5, 8, 12],
      houseEdge: 0.03,
      rtpRange: [0.93, 0.99],
    },
    BACCARAT: {
      name: 'Baccarat',
      payouts: { player: 2.0, banker: 1.95, tie: 9.0 },
      rtpRange: [0.95, 1.00],
    },
  },

  SHOP: {
    SHELF_SLOTS: 4,
    REROLL_COST: 2,
    CHALLENGE_REROLL_COST: 1,
  },

  BODY_PARTS: {
    eye:   { name: 'Eye',   sellTickets: 3, buybackTickets: 4, desc: 'Blacks out half of your vision.' },
    mouth: { name: 'Mouth', sellTickets: 3, buybackTickets: 4, desc: 'Disables voice chat & Microphone item.' },
    body:  { name: 'Body',  sellTickets: 5, buybackTickets: 6, desc: 'Cannot walk — roll along the ground only.' },
  },

  ITEM_TUNING: {
    ANGELS_REEL_CHANCE: 0.60,
    DEVILS_REEL_WIN_CHANCE: 0.55,
    DEVILS_REEL_MULT: 3.0,
    TASER_MAX_BET_MULT: 5.0,
    QUOTA_GUN_FRACTION: 0.33,
    DRINK_PROFIT_MULT: 2.0,
    DRINK_DURATION_SEC: 30,
    TIME_MACHINE_REWIND_SEC: 60,
    CAMERA_BONUS_FRACTION: 0.35,
    CAMERA_WINDOW_SEC: 20,
    STAKE_HOLDER_POWER_PER_STACK: 0.20,
    MIC_DURATION_SEC: 25,
    MIC_RADIUS: 6.5,
    MIC_MAX_PROFIT_BONUS: 0.60,
    INSURANCE_LOSS_REDUCTION: 0.25,
    CONFIDENCE_PROFIT_BONUS: 0.50,
    HOLY_STATUE_RADIUS: 7.5,
    HOLY_STATUE_CHARGES: 3,
    BONUS_DRAW_BASE_CHANCE: 0.15,
    BONUS_DRAW_PER_EXTRA: 0.10,
  },

  ITEMS: [
    { id: 'angels_reel',        name: "Angel's Reel",        price: 3, passive: false, color: 0xfef08a, icon: '😇', effect: 'Spin for a chance to fully refund your last loss.' },
    { id: 'devils_reel',        name: "Devil's Reel",        price: 3, passive: false, color: 0xef4444, icon: '😈', effect: 'Spin to triple your last win or lose it all.' },
    { id: 'taser',              name: 'Taser',               price: 4, passive: false, color: 0x38bdf8, icon: '⚡', effect: 'Use near a table to raise its max bet ~5×.' },
    { id: 'mystery_box',        name: 'Mystery Box',         price: 4, passive: false, color: 0xc084fc, icon: '🎁', effect: 'Opens into one random item.' },
    { id: 'golden_chip',        name: 'Golden Chip',         price: 4, passive: false, color: 0xfacc15, icon: '🪙', effect: 'Arms one free All-In; nothing deducted on loss.' },
    { id: 'quota_gun',          name: 'Quota Gun',           price: 5, passive: false, color: 0xf97316, icon: '🔫', effect: 'Shoots off 1 body part; pays 33% of quota instantly.' },
    { id: 'drink',              name: 'Drink',               price: 5, passive: false, color: 0x4ade80, icon: '🍺', effect: 'Doubles profit for 30s with drunk screen wobble.' },
    { id: 'time_machine',       name: 'Time Machine',        price: 6, passive: false, color: 0x60a5fa, icon: '⏱️', effect: 'Rewinds ~60s of balance & casino timer.' },
    { id: 'camera',             name: 'Camera',              price: 6, passive: false, color: 0x94a3b8, icon: '📸', effect: 'Snap right after a win to earn bonus profit.' },
    { id: 'stake_holder',       name: 'Stake Holder',        price: 6, passive: true,  color: 0xa78bfa, icon: '📈', effect: 'Passive: boosts all other team items (+20%/stack).' },
    { id: 'microphone',         name: 'Microphone',          price: 6, passive: false, color: 0xf472b6, icon: '🎤', effect: 'Aura: singing into mic boosts nearby win profit.' },
    { id: 'insurance',          name: 'Insurance',           price: 7, passive: true,  color: 0x2dd4bf, icon: '🛡️', effect: 'Passive: reduces every bet loss by ~25%.' },
    { id: 'gamblers_confidence',name: "Gambler's Confidence",price: 7, passive: true,  color: 0xfb923c, icon: '🔥', effect: 'Passive: increases every win profit by ~50%.' },
    { id: 'holy_statue',        name: 'Holy Statue',         price: 7, passive: false, color: 0xfde047, icon: '🗿', effect: 'Deploy aura: prevents loss deductions inside radius.' },
    { id: 'bonus_draw',         name: 'Bonus Draw',          price: 8, passive: true,  color: 0x34d399, icon: '🎟️', effect: 'Passive: profitable bets can drop +1 Ticket.' },
  ],

  CHALLENGES: [
    { id: 'big_bet',     floor: 1, title: 'High Roller',     desc: 'Wager at least $500 in a single bet.',        rewardTickets: 3 },
    { id: 'win_streak',  floor: 1, title: 'Hot Hands',       desc: 'Win 3 bets in a row on any table.',           rewardTickets: 4 },
    { id: 'duck_winner', floor: 1, title: 'Quack Attack',    desc: 'Win a round of Duck Race.',                   rewardTickets: 3 },
    { id: 'all_in_win',  floor: 1, title: 'Nerves of Steel', desc: 'Win an All-In bet before the timer ends.',    rewardTickets: 5 },
    { id: 'item_user',   floor: 1, title: 'Gadget Freak',    desc: 'Use any active item inside the casino.',      rewardTickets: 3 },
    { id: 'plinko_edge', floor: 2, title: 'Edge Lord',       desc: 'Hit a 2× or higher slot on Plinko.',          rewardTickets: 4 },
    { id: 'crash_2x',    floor: 2, title: 'Rocket Rider',    desc: 'Cash out at 2.0× or higher on Crash.',        rewardTickets: 4 },
    { id: 'dragon_3',    floor: 3, title: 'Dragon Slayer',   desc: 'Climb at least 3 levels on Dragon Tower.',    rewardTickets: 5 },
  ],

  COSMETICS: {
    hats: [
      { id: 'none',      name: 'No Hat',        price: 0, color: null },
      { id: 'cap_red',   name: 'Red Cap',       price: 2, color: 0xef4444 },
      { id: 'top_hat',   name: 'Lucky Top Hat', price: 4, color: 0x1e293b },
      { id: 'shark_fin', name: 'Shark Fin Cap', price: 5, color: 0x0284c7 },
      { id: 'crown',     name: 'Paper Crown',   price: 6, color: 0xfacc15 },
    ],
    outfits: [
      { id: 'hoodie_teal',  name: 'Orchid Plush',   price: 0, color: 0xd96cb8 },
      { id: 'suit_pink',    name: 'Hot Pink Suit',  price: 3, color: 0xec4899 },
      { id: 'track_gold',   name: 'Gold Tracksuit', price: 4, color: 0xeab308 },
      { id: 'tux_midnight', name: 'Midnight Tux',   price: 5, color: 0x312e81 },
    ],
    accessories: [
      { id: 'none',          name: 'No Accessory',   price: 0, color: null },
      { id: 'shades',        name: 'Cool Shades',    price: 2, color: 0x0f172a },
      { id: 'gold_chain',    name: 'Gold Chain',     price: 3, color: 0xfacc15 },
      { id: 'party_glasses', name: 'Neon Visor',     price: 4, color: 0xec4899 },
    ],
  },


  NET: {
    MAX_PLAYERS: 6,
    ROOM_CODE_LEN: 6,
    ROOM_ALPHABET: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
    HEARTBEAT_MS: 2000,
    GUEST_TIMEOUT_MS: 10000,
    HOST_RECONNECT_MS: 20000,
    JOIN_TIMEOUT_MS: 15000,
    REJOIN_GRACE_MS: 120000,
    RESYNC_MS: 5000,
    CHECKSUM_MS: 2000,
    PING_MS: 5000,
    POSE_HZ: 15,
    POSE_BUFFER_MS: 100,
    READY_COUNTDOWN_S: 10,
    TURN_ENDPOINT: '/api/turn-credentials',
    TURN_FETCH_TIMEOUT_MS: 3000,
    ICE_SERVERS: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      // Optional TURN relay for strict NAT / different networks (see README.md for free credentials):
      // {
      //   urls: 'turn:YOUR_TURN_HOST:3478',
      //   username: 'YOUR_TURN_USERNAME',
      //   credential: 'YOUR_TURN_PASSWORD',
      // },
    ],
  },

  PLAYER: {
    EYE_HEIGHT: 1.65,
    CROUCH_HEIGHT: 0.95,
    ROLL_HEIGHT: 0.45,
    MOVE_SPEED: 7.2,
    SPRINT_SPEED: 10.2,
    CROUCH_SPEED: 3.6,
    ROLL_SPEED: 4.5,
    BASE_FOV: 72,
    SPRINT_FOV: 79,
    FOCUS_FOV: 56,
    HEAD_BOB_AMP: 0.042,
    HEAD_BOB_FREQ: 10.5,
    JUMP_SPEED: 7.4,
    DOUBLE_JUMP_SPEED: 6.8,
    MAX_JUMPS: 2,
    GRAVITY: -20.5,
    INTERACT_DISTANCE: 4.8,
    THROW_MIN_SPEED: 7.5,
    THROW_MAX_SPEED: 19.5,
    THROW_CHARGE_TIME: 1.1,
    BAT_COOLDOWN: 0.45,
    BAT_IMPULSE: 16.0,
  },

  DEFAULT_SETTINGS: {
    sensitivity: 1.0,
    invertX: false,
    invertY: false,
    volume: 0.6,
    muted: false,
    musicEnabled: true,
    highQuality: true,
    graphicsPreset: 'medium',
    bloomStrength: 1.0,
    reflectionsIntensity: 1.0,
    headBobEnabled: true,
    keybinds: {
      forward: 'KeyW',
      backward: 'KeyS',
      left: 'KeyA',
      right: 'KeyD',
      jump: 'Space',
      crouch: 'ControlLeft',
      interact: 'KeyE',
      drop: 'KeyQ',
      emote: 'KeyG',
    },
  },
};
