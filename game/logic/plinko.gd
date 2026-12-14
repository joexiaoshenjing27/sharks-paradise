class_name PlinkoLogic
extends RefCounted

const ROWS: int = 8

const RISK_MODES: Array[Dictionary] = [
	{"id": "LOW",  "color": "#16a34a", "mults": [4.0, 2.0, 1.3, 1.0, 0.7, 1.0, 1.3, 2.0, 4.0]},
	{"id": "MED",  "color": "#d97706", "mults": [10.0, 4.0, 2.0, 1.0, 0.4, 1.0, 2.0, 4.0, 10.0]},
	{"id": "HIGH", "color": "#dc2626", "mults": [25.0, 8.0, 2.5, 0.5, 0.2, 0.5, 2.5, 8.0, 25.0]},
]

static func get_mode(risk_id: String) -> Dictionary:
	var up: String = risk_id.to_upper()
	for m in RISK_MODES:
		if str(m["id"]) == up:
			return m
	return RISK_MODES[1]

static func resolve_drop(wager: int, risk_id: String, rng: SeededRNG) -> Dictionary:
	var mode: Dictionary = get_mode(risk_id)
	var path: Array[int] = []
	var bin_index: int = 0
	for _r in range(ROWS):
		var dir: int = -1 if rng.next() < 0.5 else 1
		path.append(dir)
		if dir == 1:
			bin_index += 1
	var mults: Array = mode["mults"]
	var mult: float = float(mults[bin_index])
	var payout: int = int(floor(float(wager) * mult + 0.5))
	return {
		"risk_id": str(mode["id"]),
		"path": path,
		"bin_index": bin_index,
		"mult": mult,
		"payout": payout,
		"won": payout > wager,
	}

static func bin_index_from_path(path: Array) -> int:
	var x: float = 0.0
	for dir in path:
		x += float(dir) * 0.5
	return int(round(x + float(path.size()) * 0.5))

static func resolve(wager: int, choice: Variant, rng: SeededRNG) -> Dictionary:
	var risk_id: String = str(choice) if choice != null else "MED"
	return resolve_drop(wager, risk_id, rng)
