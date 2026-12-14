class_name SlotsLogic
extends RefCounted

const SLOT_SYMBOLS: Array[Dictionary] = [
	{"id": "eye",    "pay3": 15.0, "pay2": 2.0, "color": "#facc15"},
	{"id": "ankh",   "pay3": 8.0,  "pay2": 1.5, "color": "#f59e0b"},
	{"id": "beetle", "pay3": 5.0,  "pay2": 1.2, "color": "#4ade80"},
	{"id": "lotus",  "pay3": 3.0,  "pay2": 1.0, "color": "#38bdf8"},
]

const REEL_STOP_IDS: Array[int] = [0, 1, 2, 3, 0, 1, 2, 3]

static func resolve_spin(wager: int, rng: SeededRNG) -> Dictionary:
	var s0: int = rng.int_range(0, REEL_STOP_IDS.size() - 1)
	var s1: int = rng.int_range(0, REEL_STOP_IDS.size() - 1)
	var s2: int = rng.int_range(0, REEL_STOP_IDS.size() - 1)
	var stops: Array[int] = [s0, s1, s2]

	var sym0: Dictionary = SLOT_SYMBOLS[REEL_STOP_IDS[s0]]
	var sym1: Dictionary = SLOT_SYMBOLS[REEL_STOP_IDS[s1]]
	var sym2: Dictionary = SLOT_SYMBOLS[REEL_STOP_IDS[s2]]

	var mult: float = 0.0
	var match_type: String = "none"
	if sym0["id"] == sym1["id"] and sym1["id"] == sym2["id"]:
		mult = float(sym0["pay3"])
		match_type = "triple"
	elif sym0["id"] == sym1["id"]:
		mult = float(sym0["pay2"])
		match_type = "pair"
	elif sym1["id"] == sym2["id"]:
		mult = float(sym1["pay2"])
		match_type = "pair"
	elif sym0["id"] == sym2["id"]:
		mult = float(sym0["pay2"])
		match_type = "pair"

	var payout: int = int(floor(float(wager) * mult + 0.5))
	return {
		"stops": stops,
		"symbol_ids": [sym0["id"], sym1["id"], sym2["id"]],
		"mult": mult,
		"payout": payout,
		"won": payout > wager,
		"match_type": match_type,
		"has_suspense": sym0["id"] == sym1["id"],
	}

static func target_reel_x_for_stop(stop_index: int) -> float:
	var step: float = TAU / float(REEL_STOP_IDS.size())
	return (float(stop_index) + 0.5) * step

static func stop_index_from_reel_x(rot_x: float) -> int:
	var step: float = TAU / float(REEL_STOP_IDS.size())
	var norm: float = fposmod(rot_x, TAU)
	return int(floor(norm / step)) % REEL_STOP_IDS.size()

static func resolve(wager: int, _choice: Variant, rng: SeededRNG) -> Dictionary:
	return resolve_spin(wager, rng)
