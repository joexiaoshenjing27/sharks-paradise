extends Node

const TITLE := "Shark's Paradise"
const VERSION := "3.0.0"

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
}

const FLOORS := [
	{
		"floor": 1,
		"name_key": "floor.1.name",
		"min_bet": 50,
		"max_bet": 1000,
		"tables": ["roulette", "wheel_of_fortune", "duck_race", "blackjack", "slots", "street_craps"],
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

const NET := {
	"max_players": 6,
	"room_code_len": 6,
	"room_alphabet": "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
	"signal_ws_base": "wss://ntfy.sh",
	"signal_http_base": "https://ntfy.sh",
	"heartbeat_sec": 2.0,
	"peerjs_heartbeat_sec": 5.0,
	"guest_timeout_sec": 10.0,
	"host_reconnect_sec": 20.0,
	"join_timeout_sec": 15.0,
	"rejoin_grace_sec": 120.0,
	"resync_sec": 5.0,
	"checksum_sec": 2.0,
	"pose_hz": 15.0,
	"pose_buffer_ms": 100,
	"ready_countdown_sec": 10.0,
}

const ICE_SERVERS := [
	{"urls": ["stun:stun.l.google.com:19302"]},
	{"urls": ["stun:stun1.l.google.com:19302"]},
	# Optional TURN relay for strict NAT / different networks (see README.md for free credentials):
	# {
	#   "urls": ["turn:YOUR_TURN_HOST:3478"],
	#   "username": "YOUR_TURN_USERNAME",
	#   "credential": "YOUR_TURN_PASSWORD",
	# },
]

func get_floor_config(_floor_num: int = 1) -> Dictionary:
	return FLOORS[0]
