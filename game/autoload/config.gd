extends Node

const TITLE := "Shark's Paradise"
const VERSION := "3.1.0"

const DEFAULT_RULES := {
	"timer_enabled": true,
	"timer_seconds": 300,
	"difficulty": "normal",
	"starting_money": 1000,
	"starting_tickets": 6,
	"endless_mode": false,
}

const DIFFICULTIES := {
	"easy": {"quota_growth_mult": 0.85},
	"normal": {"quota_growth_mult": 1.00},
	"hard": {"quota_growth_mult": 1.25},
}

const CAMPAIGN := {
	"days_per_floor": 3,
	"total_floors": 4,
	"final_day": 13,
	"final_debt": 14000000,
	"endless_growth_mult": 2.2,
	"daily_growth_rates": [
		1.25, 1.35, 1.45,
		1.55, 1.65, 1.75,
		1.85, 1.95, 2.05,
		2.15, 2.25, 2.40,
	],
	"base_quotas": [
		1200, 1600, 2400,
		4100, 7800, 16000,
		37000, 96000, 290000,
		960000, 3500000, 14000000,
	],
	"excess_carry_factor": 0.5,
	"excess_breakpoints": [
		{"ratio": 1.10, "bonus_tickets": 1},
		{"ratio": 1.50, "bonus_tickets": 2},
		{"ratio": 2.00, "bonus_tickets": 4},
		{"ratio": 3.00, "bonus_tickets": 6},
	],
	"base_clear_tickets": 3,
	"warning_timer_seconds": 30,
	"challenge_reroll_cost": 1,
}

const FLOORS := [
	{
		"floor": 1,
		"name_key": "floor.1.name",
		"min_bet": 50,
		"max_bet": 1000,
		"tables": ["roulette", "wheel_of_fortune", "duck_race", "blackjack", "slots", "street_craps"],
	},
	{
		"floor": 2,
		"name_key": "floor.2.name",
		"min_bet": 250,
		"max_bet": 10000,
		"tables": ["penguin_cross", "crash", "hilo", "keno", "plinko", "money_wheel"],
	},
	{
		"floor": 3,
		"name_key": "floor.3.name",
		"min_bet": 2500,
		"max_bet": 150000,
		"tables": ["dragon_tower", "poker_1p", "mine_sweeper", "baccarat"],
	},
	{
		"floor": 4,
		"name_key": "floor.4.name",
		"min_bet": 25000,
		"max_bet": 5000000,
		"tables": [
			"roulette", "wheel_of_fortune", "duck_race", "blackjack", "slots", "street_craps",
			"penguin_cross", "crash", "hilo", "keno", "plinko", "money_wheel",
			"dragon_tower", "poker_1p", "mine_sweeper", "baccarat",
		],
	},
]

const KEYPAD := {
	"max_digits": 9,
	"draft_timeout_sec": 15.0,
}

const CHALLENGES := [
	{"id": "win_streak_3", "title_key": "challenge.win_streak.title", "desc_key": "challenge.win_streak.desc", "reward_tickets": 2},
	{"id": "high_roller", "title_key": "challenge.high_roller.title", "desc_key": "challenge.high_roller.desc", "reward_tickets": 2},
	{"id": "variety_3", "title_key": "challenge.variety.title", "desc_key": "challenge.variety.desc", "reward_tickets": 2},
	{"id": "fast_clear", "title_key": "challenge.fast_clear.title", "desc_key": "challenge.fast_clear.desc", "reward_tickets": 3},
]

const COSMETIC_COLORS := [
	{"hex": "#EFA3B4", "name_key": "wardrobe.color_pink"},
	{"hex": "#F8D866", "name_key": "wardrobe.color_yellow"},
	{"hex": "#8AC999", "name_key": "wardrobe.color_sage"},
	{"hex": "#6BC5F2", "name_key": "wardrobe.color_sky"},
	{"hex": "#F29D74", "name_key": "wardrobe.color_terracotta"},
	{"hex": "#F2F0EB", "name_key": "wardrobe.color_chalk"},
	{"hex": "#94A3B8", "name_key": "wardrobe.color_slate"},
	{"hex": "#B794F4", "name_key": "wardrobe.color_orchid"},
	{"hex": "#F56565", "name_key": "wardrobe.color_coral"},
	{"hex": "#4FD1C5", "name_key": "wardrobe.color_mint"},
]

const COSMETIC_HATS := [
	{"id": "none", "name_key": "wardrobe.hat_none"},
	{"id": "top_hat", "name_key": "wardrobe.hat_top_hat"},
	{"id": "crown", "name_key": "wardrobe.hat_crown"},
	{"id": "cowboy_hat", "name_key": "wardrobe.hat_cowboy_hat"},
	{"id": "fez", "name_key": "wardrobe.hat_fez"},
	{"id": "propeller_cap", "name_key": "wardrobe.hat_propeller_cap"},
	{"id": "banana_peel", "name_key": "wardrobe.hat_banana_peel"},
	{"id": "bunny_hood", "name_key": "wardrobe.hat_bunny_hood"},
	{"id": "beanie", "name_key": "wardrobe.hat_beanie"},
	{"id": "shark_fin", "name_key": "wardrobe.hat_shark_fin"},
	{"id": "visor", "name_key": "wardrobe.hat_visor"},
	{"id": "cap", "name_key": "wardrobe.hat_cap"},
]

const COSMETIC_OUTFITS := [
	{"id": "none", "name_key": "wardrobe.outfit_none"},
	{"id": "tux_vest", "name_key": "wardrobe.outfit_tux_vest"},
	{"id": "star_tunic", "name_key": "wardrobe.outfit_star_tunic"},
	{"id": "suit_jacket", "name_key": "wardrobe.outfit_suit_jacket"},
	{"id": "pirate_coat", "name_key": "wardrobe.outfit_pirate_coat"},
	{"id": "cloak_cape", "name_key": "wardrobe.outfit_cloak_cape"},
	{"id": "dealer_suit", "name_key": "wardrobe.outfit_dealer_suit"},
	{"id": "tracksuit", "name_key": "wardrobe.outfit_tracksuit"},
]

const COSMETIC_ACCESSORIES := [
	{"id": "none", "name_key": "wardrobe.acc_none", "slot": "face"},
	{"id": "monocle", "name_key": "wardrobe.acc_monocle", "slot": "face"},
	{"id": "handlebar_mustache", "name_key": "wardrobe.acc_handlebar_mustache", "slot": "face"},
	{"id": "round_glasses", "name_key": "wardrobe.acc_round_glasses", "slot": "face"},
	{"id": "shades", "name_key": "wardrobe.acc_shades", "slot": "face"},
	{"id": "spiky_party_glasses", "name_key": "wardrobe.acc_spiky_party_glasses", "slot": "face"},
	{"id": "eyepatch", "name_key": "wardrobe.acc_eyepatch", "slot": "face"},
	{"id": "bowtie", "name_key": "wardrobe.acc_bowtie", "slot": "neck"},
	{"id": "gold_chain", "name_key": "wardrobe.acc_gold_chain", "slot": "neck"},
]

const NET := {
	"max_players": 6,
	"room_code_len": 6,
	"room_alphabet": "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
	"signal_mqtt_urls": [
		"wss://broker.hivemq.com:8884/mqtt",
		"wss://broker.emqx.io:8084/mqtt",
	],
	"turn_endpoint": "https://sp-turn-relay.joexiaoshenjing.workers.dev/api/turn",
	"feedback_endpoint": "https://sp-feedback-ai.joexiaoshenjing.workers.dev/api/feedback",
	"heartbeat_sec": 2.0,
	"peerjs_heartbeat_sec": 5.0,
	"guest_timeout_sec": 10.0,
	"host_reconnect_sec": 20.0,
	"join_timeout_sec": 25.0,
	"rejoin_grace_sec": 120.0,
	"resync_sec": 5.0,
	"checksum_sec": 2.0,
	"pose_hz": 15.0,
	"pose_buffer_ms": 100,
	"ready_countdown_sec": 10.0,
}

# Verified fast STUN servers + optional custom TURN override via localStorage('sp_custom_turn')
const ICE_SERVERS := [
	{"urls": ["stun:stun.l.google.com:19302"]},
	{"urls": ["stun:stun1.l.google.com:19302"]},
	{"urls": ["stun:stun.cloudflare.com:3478"]},
]

func get_ice_servers() -> Array:
	var list := ICE_SERVERS.duplicate(true)
	if OS.has_feature("web"):
		var raw = JavaScriptBridge.eval("window.localStorage ? (localStorage.getItem('sp_custom_turn') || '') : ''")
		if typeof(raw) == TYPE_STRING and not str(raw).is_empty():
			var parsed = JSON.parse_string(str(raw))
			if typeof(parsed) == TYPE_ARRAY:
				for entry in parsed:
					if typeof(entry) == TYPE_DICTIONARY and entry.has("urls"):
						list.push_front(entry)
	return list

func get_floor_config(floor_num: int = 1) -> Dictionary:
	var idx := clampi(floor_num - 1, 0, FLOORS.size() - 1)
	return FLOORS[idx]
