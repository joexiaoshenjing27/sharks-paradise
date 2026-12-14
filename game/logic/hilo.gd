class_name HiLoLogic
extends RefCounted

const MIN_DIAL: int = 5
const MAX_DIAL: int = 95
const DEFAULT_DIAL: int = 50
const HOUSE_EDGE: float = 0.03

static func clamp_dial(dial: Variant) -> int:
	var n: float = float(dial)
	if is_nan(n) or is_inf(n):
		return DEFAULT_DIAL
	return clampi(int(round(n)), MIN_DIAL, MAX_DIAL)

static func get_odds(dial: Variant = DEFAULT_DIAL) -> Dictionary:
	var d: int = clamp_dial(dial)
	var low_chance: int = d
	var high_chance: int = 100 - d
	var rtp: float = 1.0 - HOUSE_EDGE
	var low_mult: float = round((rtp / (float(low_chance) / 100.0)) * 100.0) / 100.0
	var high_mult: float = round((rtp / (float(high_chance) / 100.0)) * 100.0) / 100.0
	return {
		"dial": d,
		"low_chance": low_chance,
		"high_chance": high_chance,
		"low_mult": low_mult,
		"high_mult": high_mult,
	}

static func resolve_roll(wager: int, dial: Variant, side: String, rng: SeededRNG) -> Dictionary:
	var d: int = clamp_dial(dial)
	var chosen_side: String = "low" if side == "low" else "high"
	var raw: float = rng.next() * 100.0
	var roll: float = round(clampf(raw, 0.0, 99.99) * 100.0) / 100.0
	var odds: Dictionary = get_odds(d)
	var won: bool = (roll > float(d)) if chosen_side == "high" else (roll < float(d))
	var active_mult: float = float(odds["high_mult"]) if chosen_side == "high" else float(odds["low_mult"])
	var payout: int = int(floor(float(wager) * active_mult + 0.5)) if won else 0
	return {
		"dial": d,
		"side": chosen_side,
		"roll": roll,
		"won": won,
		"mult": active_mult if won else 0.0,
		"active_mult": active_mult,
		"payout": payout,
		"odds": odds,
	}

static func resolve(wager: int, choice: Variant, rng: SeededRNG) -> Dictionary:
	var dial: int = DEFAULT_DIAL
	var side: String = "high"
	if typeof(choice) == TYPE_DICTIONARY:
		dial = clamp_dial(choice.get("dial", DEFAULT_DIAL))
		side = str(choice.get("side", "high"))
	elif typeof(choice) == TYPE_STRING:
		side = "low" if str(choice) == "low" else "high"
	return resolve_roll(wager, dial, side, rng)
