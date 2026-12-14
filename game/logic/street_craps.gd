class_name StreetCrapsLogic
extends RefCounted

const DIE_FACE_ROTATIONS: Dictionary = {
	1: Vector2(0.0, 0.0),
	2: Vector2(-PI * 0.5, 0.0),
	3: Vector2(0.0, PI * 0.5),
	4: Vector2(0.0, -PI * 0.5),
	5: Vector2(PI * 0.5, 0.0),
	6: Vector2(PI, 0.0),
}

static func roll_two_dice(rng: SeededRNG) -> Dictionary:
	var d1: int = rng.int_range(1, 6)
	var d2: int = rng.int_range(1, 6)
	return {"d1": d1, "d2": d2, "sum": d1 + d2}

static func resolve_roll(bet_type: String, wager: int, current_point: Variant, rng: SeededRNG) -> Dictionary:
	var r: Dictionary = roll_two_dice(rng)
	var d1: int = int(r["d1"])
	var d2: int = int(r["d2"])
	var total: int = int(r["sum"])

	if bet_type == "field":
		var mult: float = 0.0
		if total == 2 or total == 12:
			mult = 3.0
		elif total == 3 or total == 4 or total == 9 or total == 10 or total == 11:
			mult = 2.0
		return {
			"d1": d1, "d2": d2, "sum": total,
			"status": "WIN" if mult > 0.0 else "LOSE",
			"next_point": null,
			"mult": mult,
			"payout": int(floor(float(wager) * mult + 0.5)),
			"won": mult > 1.0,
		}

	if bet_type == "seven":
		var mult: float = 5.0 if total == 7 else 0.0
		return {
			"d1": d1, "d2": d2, "sum": total,
			"status": "WIN" if mult > 0.0 else "LOSE",
			"next_point": null,
			"mult": mult,
			"payout": int(floor(float(wager) * mult + 0.5)),
			"won": mult > 1.0,
		}

	if bet_type == "pass":
		if current_point == null:
			if total == 7 or total == 11:
				return {"d1": d1, "d2": d2, "sum": total, "status": "WIN", "next_point": null, "mult": 2.0, "payout": wager * 2, "won": true}
			if total == 2 or total == 3 or total == 12:
				return {"d1": d1, "d2": d2, "sum": total, "status": "LOSE", "next_point": null, "mult": 0.0, "payout": 0, "won": false}
			return {"d1": d1, "d2": d2, "sum": total, "status": "POINT", "next_point": total, "mult": 0.0, "payout": 0, "won": false}
		else:
			if total == int(current_point):
				return {"d1": d1, "d2": d2, "sum": total, "status": "WIN", "next_point": null, "mult": 2.0, "payout": wager * 2, "won": true}
			if total == 7:
				return {"d1": d1, "d2": d2, "sum": total, "status": "LOSE", "next_point": null, "mult": 0.0, "payout": 0, "won": false}
			return {"d1": d1, "d2": d2, "sum": total, "status": "POINT", "next_point": int(current_point), "mult": 0.0, "payout": 0, "won": false}

	# dont_pass
	if current_point == null:
		if total == 2 or total == 3:
			return {"d1": d1, "d2": d2, "sum": total, "status": "WIN", "next_point": null, "mult": 2.0, "payout": wager * 2, "won": true}
		if total == 12:
			return {"d1": d1, "d2": d2, "sum": total, "status": "PUSH", "next_point": null, "mult": 1.0, "payout": wager, "won": false}
		if total == 7 or total == 11:
			return {"d1": d1, "d2": d2, "sum": total, "status": "LOSE", "next_point": null, "mult": 0.0, "payout": 0, "won": false}
		return {"d1": d1, "d2": d2, "sum": total, "status": "POINT", "next_point": total, "mult": 0.0, "payout": 0, "won": false}
	else:
		if total == 7:
			return {"d1": d1, "d2": d2, "sum": total, "status": "WIN", "next_point": null, "mult": 2.0, "payout": wager * 2, "won": true}
		if total == int(current_point):
			return {"d1": d1, "d2": d2, "sum": total, "status": "LOSE", "next_point": null, "mult": 0.0, "payout": 0, "won": false}
		return {"d1": d1, "d2": d2, "sum": total, "status": "POINT", "next_point": int(current_point), "mult": 0.0, "payout": 0, "won": false}

static func start_round(wager: int, choice: Variant, rng: SeededRNG) -> Dictionary:
	var bet_type: String = str(choice) if choice != null else "pass"
	var first: Dictionary = resolve_roll(bet_type, wager, null, rng)
	var is_point: bool = str(first["status"]) == "POINT"
	var state: Dictionary = {
		"wager": wager,
		"bet_type": bet_type,
		"point": first["next_point"],
		"rolls": [first],
	}
	return {
		"state": state,
		"public_init": {
			"bet_type": bet_type,
			"d1": int(first["d1"]),
			"d2": int(first["d2"]),
			"sum": int(first["sum"]),
			"status": str(first["status"]),
			"point": first["next_point"],
			"needs_roll": is_point,
		},
		"auto_settle": not is_point,
		"outcome": {} if is_point else first,
	}

static func step_round(state: Dictionary, _action: String, _payload: Dictionary, rng: SeededRNG) -> Dictionary:
	var s: Dictionary = state.duplicate(true)
	var bet_type: String = str(s.get("bet_type", "pass"))
	var wager: int = int(s.get("wager", 0))
	var current_point: Variant = s.get("point", null)
	var res: Dictionary = resolve_roll(bet_type, wager, current_point, rng)
	var rolls: Array = s.get("rolls", [])
	rolls.append(res)
	s["rolls"] = rolls
	s["point"] = res["next_point"]
	var finished: bool = str(res["status"]) != "POINT"
	return {
		"state": s,
		"step_data": {
			"action": "roll",
			"bet_type": bet_type,
			"d1": int(res["d1"]),
			"d2": int(res["d2"]),
			"sum": int(res["sum"]),
			"status": str(res["status"]),
			"point": res["next_point"],
			"needs_roll": not finished,
		},
		"finished": finished,
		"outcome": res if finished else {},
		"extra_wager": 0,
	}
