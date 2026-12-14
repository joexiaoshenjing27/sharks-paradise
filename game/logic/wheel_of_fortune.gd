class_name WheelOfFortuneLogic
extends RefCounted

const WOF_SEGMENTS: Array[Dictionary] = [
	{"id": "8x",   "mult": 8.0, "color": "#eab308", "text": "#0f172a"},
	{"id": "0.1x", "mult": 0.1, "color": "#475569", "text": "#f1f5f9"},
	{"id": "0.5x", "mult": 0.5, "color": "#0284c7", "text": "#f8fafc"},
	{"id": "0x",   "mult": 0.0, "color": "#1e293b", "text": "#94a3b8"},
	{"id": "1.5x", "mult": 1.5, "color": "#16a34a", "text": "#f8fafc"},
	{"id": "0.1x", "mult": 0.1, "color": "#475569", "text": "#f1f5f9"},
	{"id": "0.5x", "mult": 0.5, "color": "#0284c7", "text": "#f8fafc"},
	{"id": "2x",   "mult": 2.0, "color": "#d97706", "text": "#f8fafc"},
	{"id": "0.1x", "mult": 0.1, "color": "#475569", "text": "#f1f5f9"},
	{"id": "0x",   "mult": 0.0, "color": "#1e293b", "text": "#94a3b8"},
	{"id": "0.5x", "mult": 0.5, "color": "#0284c7", "text": "#f8fafc"},
	{"id": "0.1x", "mult": 0.1, "color": "#475569", "text": "#f1f5f9"},
	{"id": "4x",   "mult": 4.0, "color": "#9333ea", "text": "#f8fafc"},
	{"id": "0.1x", "mult": 0.1, "color": "#475569", "text": "#f1f5f9"},
	{"id": "0.5x", "mult": 0.5, "color": "#0284c7", "text": "#f8fafc"},
	{"id": "0x",   "mult": 0.0, "color": "#1e293b", "text": "#94a3b8"},
	{"id": "1.5x", "mult": 1.5, "color": "#16a34a", "text": "#f8fafc"},
	{"id": "0.5x", "mult": 0.5, "color": "#0284c7", "text": "#f8fafc"},
	{"id": "0.1x", "mult": 0.1, "color": "#475569", "text": "#f1f5f9"},
	{"id": "2x",   "mult": 2.0, "color": "#d97706", "text": "#f8fafc"},
	{"id": "0.5x", "mult": 0.5, "color": "#0284c7", "text": "#f8fafc"},
	{"id": "0x",   "mult": 0.0, "color": "#1e293b", "text": "#94a3b8"},
	{"id": "0.5x", "mult": 0.5, "color": "#0284c7", "text": "#f8fafc"},
	{"id": "0.1x", "mult": 0.1, "color": "#475569", "text": "#f1f5f9"},
]

static func resolve_spin(wager: int, rng: SeededRNG) -> Dictionary:
	var segment_index: int = rng.int_range(0, WOF_SEGMENTS.size() - 1)
	var seg: Dictionary = WOF_SEGMENTS[segment_index]
	var mult: float = float(seg["mult"])
	var payout: int = int(floor(float(wager) * mult + 0.5))
	return {
		"segment_index": segment_index,
		"segment_id": str(seg["id"]),
		"mult": mult,
		"payout": payout,
		"won": payout > wager,
		"is_partial_refund": mult > 0.0 and mult < 1.0,
	}

static func target_wheel_z_for_segment(segment_index: int) -> float:
	var step: float = TAU / float(WOF_SEGMENTS.size())
	return PI * 0.5 + (float(segment_index) + 0.5) * step

static func segment_index_from_wheel_z(rot_z: float) -> int:
	var step: float = TAU / float(WOF_SEGMENTS.size())
	var rel: float = fposmod(rot_z - PI * 0.5, TAU)
	return int(floor(rel / step)) % WOF_SEGMENTS.size()

static func resolve(wager: int, _choice: Variant, rng: SeededRNG) -> Dictionary:
	# Direct multiplier wheel: NO pre-pick selection!
	return resolve_spin(wager, rng)
