class_name CrashLogic
extends RefCounted

const CRASH_GROWTH_RATE: float = 0.28
const CRASH_MAX_MULT: float = 50.0

static func roll_crash_point(rng: SeededRNG) -> float:
	var u: float = rng.next()
	if u < 0.03:
		return 1.00
	var raw: float = 0.97 / maxf(0.001, 1.0 - u)
	return minf(CRASH_MAX_MULT, maxf(1.01, floor(raw * 100.0) / 100.0))

static func multiplier_at_time(elapsed_sec: float) -> float:
	if elapsed_sec <= 0.0:
		return 1.00
	return minf(CRASH_MAX_MULT, floor(exp(CRASH_GROWTH_RATE * elapsed_sec) * 100.0) / 100.0)

static func time_for_multiplier(mult: float) -> float:
	if mult <= 1.0:
		return 0.0
	return log(mult) / CRASH_GROWTH_RATE

static func settle_outcome(wager: int, crash_point: float, cash_out_mult: Variant) -> Dictionary:
	if cash_out_mult != null and float(cash_out_mult) > 0.0 and float(cash_out_mult) < crash_point:
		var cm: float = float(cash_out_mult)
		var payout: int = int(floor(float(wager) * cm + 0.5))
		return {
			"crashed": false,
			"cash_out_mult": cm,
			"crash_point": crash_point,
			"mult": cm,
			"payout": payout,
			"won": payout > wager,
		}
	return {
		"crashed": true,
		"cash_out_mult": null,
		"crash_point": crash_point,
		"mult": 0.0,
		"payout": 0,
		"won": false,
	}

static func start_round(wager: int, _choice: Variant, rng: SeededRNG) -> Dictionary:
	var crash_point: float = roll_crash_point(rng)
	var crash_time: float = time_for_multiplier(crash_point)
	var instant_crash: bool = crash_point <= 1.00
	var state: Dictionary = {
		"wager": wager,
		"crash_point": crash_point,
		"crash_time": crash_time,
		"started_msec": Time.get_ticks_msec(),
	}
	var outcome: Dictionary = {}
	if instant_crash:
		outcome = settle_outcome(wager, crash_point, null)
	return {
		"state": state,
		"public_init": {
			"crash_point": crash_point,
			"crash_time": crash_time,
			"instant_crash": instant_crash,
		},
		"auto_settle": instant_crash,
		"outcome": outcome,
	}

static func step_round(state: Dictionary, action: String, payload: Dictionary, _rng: SeededRNG) -> Dictionary:
	var s: Dictionary = state.duplicate(true)
	var wager: int = int(s.get("wager", 0))
	var crash_point: float = float(s.get("crash_point", 1.0))
	var crash_time: float = float(s.get("crash_time", 0.0))

	if action == "eject" or action == "cashout":
		var fallback_elapsed: float = maxf(0.0, float(Time.get_ticks_msec() - int(s.get("started_msec", Time.get_ticks_msec()))) / 1000.0)
		var elapsed: float = float(payload.get("elapsed", fallback_elapsed))
		var live_mult: float = float(payload.get("live_mult", multiplier_at_time(elapsed)))
		var valid_eject: bool = elapsed < crash_time and live_mult < crash_point
		var out_e: Dictionary = settle_outcome(wager, crash_point, live_mult if valid_eject else null)
		return {
			"state": s,
			"step_data": {"action": "eject", "crashed": bool(out_e["crashed"]), "mult": float(out_e["mult"])},
			"finished": true,
			"outcome": out_e,
			"extra_wager": 0,
		}

	if action == "crash_timeout" or action == "timeout" or action == "crash":
		var out_c: Dictionary = settle_outcome(wager, crash_point, null)
		return {
			"state": s,
			"step_data": {"action": "crash", "crashed": true, "crash_point": crash_point},
			"finished": true,
			"outcome": out_c,
			"extra_wager": 0,
		}

	return {
		"state": s,
		"step_data": {},
		"finished": false,
		"outcome": {},
		"extra_wager": 0,
	}
