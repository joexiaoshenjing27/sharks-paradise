class_name DuckRaceLogic
extends RefCounted

const DUCK_LANES: Array[Dictionary] = [
	{"id": 0, "name_key": "duck.lane.0", "color": "#facc15"},
	{"id": 1, "name_key": "duck.lane.1", "color": "#ef4444"},
	{"id": 2, "name_key": "duck.lane.2", "color": "#3b82f6"},
	{"id": 3, "name_key": "duck.lane.3", "color": "#22c55e"},
]

const PAYOUT_MULT: float = 3.6
const RACE_DURATION: float = 4.2

static func resolve_race(wager: int, picked_lane: int, rng: SeededRNG) -> Dictionary:
	var winner_index: int = rng.int_range(0, 3)
	var others: Array = []
	for i in range(4):
		if i != winner_index:
			others.append(i)
	var shuffled_others: Array = rng.shuffle(others)

	var finish_times: Array[float] = [0.0, 0.0, 0.0, 0.0]
	finish_times[winner_index] = RACE_DURATION
	for rank in range(shuffled_others.size()):
		var lane_idx: int = int(shuffled_others[rank])
		var gap: float = 0.22 + float(rank) * 0.24 + rng.float_range(0.0, 0.14)
		finish_times[lane_idx] = RACE_DURATION + gap

	var profiles: Array[Dictionary] = []
	for idx in range(4):
		profiles.append({
			"lane": idx,
			"finish_time": finish_times[idx],
			"phase": rng.float_range(0.0, TAU),
			"freq": rng.float_range(1.4, 2.3),
			"amp": rng.float_range(0.035, 0.075),
		})

	var won: bool = picked_lane == winner_index
	var payout: int = int(floor(float(wager) * PAYOUT_MULT + 0.5)) if won else 0

	return {
		"winner_index": winner_index,
		"picked_lane": picked_lane,
		"race_duration": RACE_DURATION,
		"profiles": profiles,
		"mult": PAYOUT_MULT if won else 0.0,
		"payout": payout,
		"won": won,
	}

static func evaluate_progress(profile: Dictionary, t: float) -> float:
	if t <= 0.0:
		return 0.0
	var ft: float = float(profile["finish_time"])
	var u: float = minf(1.08, t / ft)
	if u >= 1.0:
		return 1.0 + (u - 1.0) * 0.35
	var env: float = sin(u * PI)
	var surge: float = sin(u * PI * float(profile["freq"]) + float(profile["phase"])) * float(profile["amp"]) * env
	return clampf(u + surge, 0.0, 0.998)

static func resolve(wager: int, choice: Variant, rng: SeededRNG) -> Dictionary:
	var lane: int = clampi(int(choice) if choice != null else 0, 0, 3)
	return resolve_race(wager, lane, rng)
