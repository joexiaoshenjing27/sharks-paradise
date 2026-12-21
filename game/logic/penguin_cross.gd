class_name PenguinCrossLogic
extends RefCounted

const PENGUIN_STEPS: Array[Dictionary] = [
	{"step": 1, "mult": 1.3,  "survive_prob": 0.78},
	{"step": 2, "mult": 1.8,  "survive_prob": 0.74},
	{"step": 3, "mult": 2.6,  "survive_prob": 0.70},
	{"step": 4, "mult": 4.0,  "survive_prob": 0.65},
	{"step": 5, "mult": 6.5,  "survive_prob": 0.60},
	{"step": 6, "mult": 12.0, "survive_prob": 0.52},
]

static func roll_run(rng: SeededRNG) -> Dictionary:
	var max_safe_steps: int = 0
	for s in PENGUIN_STEPS:
		var r: float = rng.next()
		if r < float(s["survive_prob"]):
			max_safe_steps = int(s["step"])
		else:
			break
	return {"max_safe_steps": max_safe_steps}

static func evaluate_step(max_safe_steps: int, target_step: int, wager: int) -> Dictionary:
	var safe: bool = target_step <= max_safe_steps
	var idx: int = target_step - 1
	var mult: float = float(PENGUIN_STEPS[idx]["mult"]) if (safe and idx >= 0 and idx < PENGUIN_STEPS.size()) else 0.0
	var current_value: int = int(floor(float(wager) * mult + 0.5)) if safe else 0
	return {
		"step": target_step,
		"safe": safe,
		"mult": mult,
		"current_value": current_value,
		"reached_goal": safe and target_step >= PENGUIN_STEPS.size(),
	}

static func start_round(wager: int, _choice: Variant, rng: SeededRNG) -> Dictionary:
	var rolled: Dictionary = roll_run(rng)
	var max_safe: int = int(rolled["max_safe_steps"])
	# Auto-hop onto Step 1 at round start
	var step1: Dictionary = evaluate_step(max_safe, 1, wager)
	var state: Dictionary = {
		"wager": wager,
		"max_safe_steps": max_safe,
		"current_step": 1,
		"current_mult": float(step1["mult"]),
		"cracked": not bool(step1["safe"]),
	}
	var auto_settle: bool = (not bool(step1["safe"])) or bool(step1["reached_goal"])
	var outcome: Dictionary = {}
	if auto_settle:
		var payout: int = int(step1["current_value"]) if bool(step1["safe"]) else 0
		outcome = {
			"step": 1,
			"cracked": not bool(step1["safe"]),
			"reached_goal": bool(step1["reached_goal"]),
			"mult": float(step1["mult"]),
			"payout": payout,
			"won": payout > wager,
		}
	return {
		"state": state,
		"public_init": {
			"step": 1,
			"safe": bool(step1["safe"]),
			"mult": float(step1["mult"]),
			"current_value": int(step1["current_value"]),
			"reached_goal": bool(step1["reached_goal"]),
		},
		"auto_settle": auto_settle,
		"outcome": outcome,
	}

static func step_round(state: Dictionary, action: String, _payload: Dictionary, _rng: SeededRNG) -> Dictionary:
	var s: Dictionary = state.duplicate(true)
	var wager: int = int(s.get("wager", 0))
	var max_safe: int = int(s.get("max_safe_steps", 0))
	var cur_step: int = int(s.get("current_step", 0))
	var cur_mult: float = float(s.get("current_mult", 0.0))

	if action == "cashout" or action == "cash_out":
		var payout: int = int(floor(float(wager) * cur_mult + 0.5))
		var out_c: Dictionary = {
			"step": cur_step,
			"cracked": false,
			"reached_goal": cur_step >= PENGUIN_STEPS.size(),
			"cashed_out": true,
			"mult": cur_mult,
			"payout": payout,
			"won": payout > wager,
		}
		return {
			"state": s,
			"step_data": {"action": "cashout", "step": cur_step, "mult": cur_mult, "payout": payout},
			"finished": true,
			"outcome": out_c,
			"extra_wager": 0,
		}

	if action == "hop":
		var next_step: int = cur_step + 1
		var res: Dictionary = evaluate_step(max_safe, next_step, wager)
		s["current_step"] = next_step
		s["current_mult"] = float(res["mult"])
		s["cracked"] = not bool(res["safe"])

		var finished: bool = (not bool(res["safe"])) or bool(res["reached_goal"])
		var outcome: Dictionary = {}
		if finished:
			var payout: int = int(res["current_value"]) if bool(res["safe"]) else 0
			outcome = {
				"step": next_step,
				"cracked": not bool(res["safe"]),
				"reached_goal": bool(res["reached_goal"]),
				"cashed_out": bool(res["reached_goal"]),
				"mult": float(res["mult"]),
				"payout": payout,
				"won": payout > wager,
			}
		return {
			"state": s,
			"step_data": {
				"action": "hop",
				"step": next_step,
				"safe": bool(res["safe"]),
				"mult": float(res["mult"]),
				"current_value": int(res["current_value"]),
				"reached_goal": bool(res["reached_goal"]),
			},
			"finished": finished,
			"outcome": outcome,
			"extra_wager": 0,
		}

	# Reject unknown/invalid actions cleanly
	return {
		"state": s,
		"step_data": {},
		"finished": false,
		"outcome": {},
		"extra_wager": 0,
	}
