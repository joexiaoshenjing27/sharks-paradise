class_name MoneyWheelLogic
extends RefCounted

const MW_COLORS: Array[Dictionary] = [
	{"id": "green",  "mult": 2.0,  "color": "#16a34a"},
	{"id": "blue",   "mult": 3.0,  "color": "#2563eb"},
	{"id": "purple", "mult": 5.0,  "color": "#9333ea"},
	{"id": "gold",   "mult": 12.0, "color": "#eab308"},
]

# 24 balanced segments: 11 green (2x), 7 blue (3x), 4 purple (5x), 2 gold (12x)
const COLOR_ORDER: Array[String] = [
	"gold", "green", "blue", "green", "purple", "green",
	"blue", "green", "blue", "green", "purple", "green",
	"gold", "green", "blue", "green", "purple", "green",
	"blue", "green", "blue", "green", "purple", "blue",
]

static func get_color_meta(cid: String) -> Dictionary:
	for c in MW_COLORS:
		if str(c["id"]) == cid:
			return c
	return MW_COLORS[0]

static func get_segment(index: int) -> Dictionary:
	var idx: int = posmod(index, COLOR_ORDER.size())
	return get_color_meta(COLOR_ORDER[idx])

static func resolve_spin(wager: int, picked_color_id: String, rng: SeededRNG) -> Dictionary:
	var segment_index: int = rng.int_range(0, COLOR_ORDER.size() - 1)
	var seg: Dictionary = get_segment(segment_index)
	var seg_id: String = str(seg["id"])
	var won: bool = seg_id == picked_color_id
	var mult: float = float(seg["mult"]) if won else 0.0
	var payout: int = int(floor(float(wager) * mult + 0.5)) if won else 0
	return {
		"segment_index": segment_index,
		"segment_id": seg_id,
		"picked_color_id": picked_color_id,
		"mult": mult,
		"payout": payout,
		"won": won,
	}

static func target_wheel_z_for_segment(segment_index: int) -> float:
	var step: float = TAU / float(COLOR_ORDER.size())
	return PI * 0.5 + (float(segment_index) + 0.5) * step

static func segment_index_from_z(rot_z: float) -> int:
	var step: float = TAU / float(COLOR_ORDER.size())
	var rel: float = fposmod(rot_z - PI * 0.5, TAU)
	return int(floor(rel / step)) % COLOR_ORDER.size()

static func resolve(wager: int, choice: Variant, rng: SeededRNG) -> Dictionary:
	var picked: String = str(choice) if choice != null else "green"
	return resolve_spin(wager, picked, rng)
