extends Node

signal state_changed
signal bank_changed(bank: int, tickets: int, delta: int, reason: String, by_player: String)
signal phase_changed(new_phase: String)
signal machine_state_changed(machine_id: String, mstate: Dictionary)

# Authority mode: true when solo/offline or host; false when guest
var network_role: String = "solo" # "solo" | "host" | "guest"
var local_peer_id: int = 1
var local_player_name: String = "Player"
var local_color_hex: String = "#EFA3B4"
var local_hat: String = "none"
var room_code: String = ""
var ui_modal_open: bool = false
var quality_preset: String = "medium" # low | medium | high

# Host-owned shared state
var phase: String = "main_menu" # main_menu | lobby | elevator | casino | summary | punishment
var day: int = 1
var floor_num: int = 1
var day_seed: String = ""
var bank: int = 1000
var day_start_bank: int = 1000
var quota: int = 1200
var tickets: int = 6
var timer_remaining: float = 300.0
var timer_running: bool = false
var phone_answered: bool = false
var challenge: Dictionary = {}
var floor_layout: Dictionary = {}
var machines: Dictionary = {} # machine_id -> { "saved_bet": int, "choice": Variant, "round_state": String }
var player_stats: Dictionary = {} # player_id (String) -> { "name", "day_bets", "day_wagered", "day_won", "day_net", "run_bets", "run_wagered", "run_won", "run_net" }
var players: Dictionary = {} # peer_id (int) -> { "id", "name", "color", "hat", "phase", "is_host" }
var last_summary: Dictionary = {}
var rules: Dictionary = {}

func _ready() -> void:
	rules = Config.DEFAULT_RULES.duplicate(true)

func is_authority() -> bool:
	return network_role != "guest"

func assert_authority(action_name: String) -> bool:
	if is_authority():
		return true
	push_error("[AuthorityViolation] Guest attempted to mutate shared state via '%s'" % action_name)
	return false

func start_new_run(player_name: String = "Player", custom_rules: Dictionary = {}) -> void:
	if not assert_authority("start_new_run"):
		return
	local_player_name = player_name if not player_name.is_empty() else "Player"
	rules = Config.DEFAULT_RULES.duplicate(true)
	for k in custom_rules.keys():
		rules[k] = custom_rules[k]

	day = 1
	floor_num = 1
	bank = int(rules["starting_money"])
	day_start_bank = bank
	tickets = int(rules["starting_tickets"])
	quota = _compute_quota_for_day(day, 0)
	day_seed = SeededRNG.generate_day_seed(day)
	timer_remaining = float(rules["timer_seconds"])
	timer_running = false
	phone_answered = false
	last_summary = {}
	player_stats = {}
	_ensure_player_stats(str(local_peer_id), local_player_name)
	_roll_daily_challenge()
	_rebuild_floor_layout_and_machines()
	phase = "lobby"
	phase_changed.emit(phase)
	state_changed.emit()

func answer_phone() -> bool:
	if not assert_authority("answer_phone"):
		return false
	if phone_answered:
		return false
	phone_answered = true
	state_changed.emit()
	return true

func enter_elevator() -> void:
	if not assert_authority("enter_elevator"):
		return
	phase = "elevator"
	timer_running = false
	phase_changed.emit(phase)
	state_changed.emit()

func enter_casino() -> void:
	if not assert_authority("enter_casino"):
		return
	day_start_bank = bank
	_reset_daily_player_stats()
	_rebuild_floor_layout_and_machines()
	timer_remaining = float(rules["timer_seconds"])
	timer_running = bool(rules["timer_enabled"])
	phase = "casino"
	phase_changed.emit(phase)
	state_changed.emit()

func add_balance(delta: int, reason: String = "", by_player: String = "") -> void:
	if not assert_authority("add_balance"):
		return
	bank = maxi(0, bank + delta)
	bank_changed.emit(bank, tickets, delta, reason, by_player)
	state_changed.emit()

func add_tickets(delta: int, reason: String = "", by_player: String = "") -> void:
	if not assert_authority("add_tickets"):
		return
	tickets = maxi(0, tickets + delta)
	bank_changed.emit(bank, tickets, 0, reason, by_player)
	state_changed.emit()

func set_machine_saved_bet(machine_id: String, amount: int) -> Dictionary:
	if not assert_authority("set_machine_saved_bet"):
		return {}
	var fc: Dictionary = Config.get_floor_config(floor_num)
	var min_bet: int = int(fc["min_bet"])
	var max_bet: int = int(fc["max_bet"])
	var clamped: int = clampi(amount, min_bet, max_bet)
	var clamp_note := ""
	if amount < min_bet:
		clamp_note = "min"
	elif amount > max_bet:
		clamp_note = "max"
	var m: Dictionary = _ensure_machine(machine_id)
	m["saved_bet"] = clamped
	machines[machine_id] = m
	machine_state_changed.emit(machine_id, m)
	state_changed.emit()
	return {"saved_bet": clamped, "clamped": clamp_note}

func set_machine_choice(machine_id: String, choice: Variant) -> void:
	if not assert_authority("set_machine_choice"):
		return
	var m: Dictionary = _ensure_machine(machine_id)
	m["choice"] = choice
	machines[machine_id] = m
	machine_state_changed.emit(machine_id, m)
	state_changed.emit()

func set_machine_round_state(machine_id: String, round_state: String) -> void:
	if not assert_authority("set_machine_round_state"):
		return
	var m: Dictionary = _ensure_machine(machine_id)
	m["round_state"] = round_state
	machines[machine_id] = m
	machine_state_changed.emit(machine_id, m)
	state_changed.emit()

func record_player_bet(player_id: String, player_name: String, wager: int) -> void:
	if not assert_authority("record_player_bet"):
		return
	var st: Dictionary = _ensure_player_stats(player_id, player_name)
	st["day_bets"] = int(st["day_bets"]) + 1
	st["day_wagered"] = int(st["day_wagered"]) + wager
	st["day_net"] = int(st["day_won"]) - int(st["day_wagered"])
	st["run_bets"] = int(st["run_bets"]) + 1
	st["run_wagered"] = int(st["run_wagered"]) + wager
	st["run_net"] = int(st["run_won"]) - int(st["run_wagered"])
	player_stats[player_id] = st
	state_changed.emit()

func record_player_payout(player_id: String, player_name: String, payout: int) -> void:
	if not assert_authority("record_player_payout"):
		return
	var st: Dictionary = _ensure_player_stats(player_id, player_name)
	st["day_won"] = int(st["day_won"]) + payout
	st["day_net"] = int(st["day_won"]) - int(st["day_wagered"])
	st["run_won"] = int(st["run_won"]) + payout
	st["run_net"] = int(st["run_won"]) - int(st["run_wagered"])
	player_stats[player_id] = st
	state_changed.emit()

func tick_timer(delta: float) -> void:
	if not is_authority():
		return
	if phase != "casino" or not timer_running:
		return
	timer_remaining = maxf(0.0, timer_remaining - delta)
	if timer_remaining <= 0.0:
		settle_day("timer")

func settle_day(reason: String = "timer") -> Dictionary:
	if not assert_authority("settle_day"):
		return {}
	if phase != "casino":
		return {}
	timer_running = false
	var met: bool = bank >= quota and bank > 0
	var ratio: float = float(bank) / float(quota) if quota > 0 else 0.0
	var excess_amount: int = maxi(0, bank - quota)
	var base_tickets: int = 0
	var bonus_tickets: int = 0
	if met:
		base_tickets = int(Config.CAMPAIGN["base_clear_tickets"])
		for bp in Config.CAMPAIGN["excess_breakpoints"]:
			if ratio >= float(bp["ratio"]):
				bonus_tickets = maxi(bonus_tickets, int(bp["bonus_tickets"]))
		tickets += base_tickets + bonus_tickets

	var biggest_winner_id := ""
	var biggest_winner_net: int = -2147483647
	var biggest_loser_id := ""
	var biggest_loser_net: int = 2147483647
	for pid in player_stats.keys():
		var st: Dictionary = player_stats[pid]
		var net_val: int = int(st["day_net"])
		if net_val > biggest_winner_net:
			biggest_winner_net = net_val
			biggest_winner_id = pid
		if net_val < biggest_loser_net:
			biggest_loser_net = net_val
			biggest_loser_id = pid

	last_summary = {
		"day": day,
		"floor": floor_num,
		"reason": reason,
		"met": met,
		"start_bank": day_start_bank,
		"end_bank": bank,
		"bank_delta": bank - day_start_bank,
		"quota": quota,
		"excess_amount": excess_amount,
		"base_tickets": base_tickets,
		"bonus_tickets": bonus_tickets,
		"total_tickets_awarded": base_tickets + bonus_tickets,
		"player_stats": player_stats.duplicate(true),
		"biggest_winner_id": biggest_winner_id,
		"biggest_loser_id": biggest_loser_id,
	}
	phase = "summary" if met else "punishment"
	phase_changed.emit(phase)
	state_changed.emit()
	return last_summary

func advance_next_day() -> void:
	if not assert_authority("advance_next_day"):
		return
	var carry_excess: int = int(last_summary.get("excess_amount", 0))
	day += 1
	floor_num = 1 # Phase 1 stays on Floor 1
	quota = _compute_quota_for_day(day, carry_excess)
	day_seed = SeededRNG.generate_day_seed(day)
	phone_answered = false
	timer_remaining = float(rules["timer_seconds"])
	timer_running = false
	_roll_daily_challenge()
	_rebuild_floor_layout_and_machines()
	phase = "lobby"
	phase_changed.emit(phase)
	state_changed.emit()

func compute_checksum() -> Dictionary:
	var t_round: int = int(round(timer_remaining))
	var fields := {
		"phase": phase,
		"day": day,
		"daySeed": day_seed,
		"bank": bank,
		"tickets": tickets,
		"timer": t_round,
	}
	var s := "%s|%d|%s|%d|%d|%d" % [phase, day, day_seed, bank, tickets, t_round]
	var h: int = 2166136261
	for i in range(s.length()):
		h = (h ^ s.unicode_at(i)) & SeededRNG.MASK32
		h = SeededRNG.imul(h, 16777619)
	var hex_str := "%08x" % (h & SeededRNG.MASK32)
	return {"hash": hex_str, "fields": fields}

func get_checksum() -> String:
	return str(compute_checksum()["hash"])

func to_snapshot() -> Dictionary:
	return {
		"phase": phase,
		"day": day,
		"floor_num": floor_num,
		"day_seed": day_seed,
		"bank": bank,
		"day_start_bank": day_start_bank,
		"quota": quota,
		"tickets": tickets,
		"timer_remaining": timer_remaining,
		"timer_running": timer_running,
		"phone_answered": phone_answered,
		"challenge": challenge.duplicate(true),
		"floor_layout": floor_layout.duplicate(true),
		"machines": machines.duplicate(true),
		"player_stats": player_stats.duplicate(true),
		"last_summary": last_summary.duplicate(true),
		"rules": rules.duplicate(true),
	}

## Applies host snapshot to shared fields ONLY. Never touches local player fields.
func apply_snapshot(snap: Dictionary) -> bool:
	var old_phase := phase
	var old_seed := day_seed
	phase = str(snap.get("phase", phase))
	day = int(snap.get("day", day))
	floor_num = int(snap.get("floor_num", floor_num))
	day_seed = str(snap.get("day_seed", day_seed))
	bank = int(snap.get("bank", bank))
	day_start_bank = int(snap.get("day_start_bank", day_start_bank))
	quota = int(snap.get("quota", quota))
	tickets = int(snap.get("tickets", tickets))
	timer_remaining = float(snap.get("timer_remaining", timer_remaining))
	timer_running = bool(snap.get("timer_running", timer_running))
	phone_answered = bool(snap.get("phone_answered", phone_answered))
	if snap.has("challenge"):
		challenge = snap["challenge"].duplicate(true)
	if snap.has("floor_layout"):
		floor_layout = snap["floor_layout"].duplicate(true)
	if snap.has("machines"):
		machines = snap["machines"].duplicate(true)
	if snap.has("player_stats"):
		player_stats = snap["player_stats"].duplicate(true)
	if snap.has("last_summary"):
		last_summary = snap["last_summary"].duplicate(true)
	if snap.has("rules"):
		rules = snap["rules"].duplicate(true)

	state_changed.emit()
	var changed_scene := (phase != old_phase) or (day_seed != old_seed)
	if phase != old_phase:
		phase_changed.emit(phase)
	return changed_scene

func _compute_quota_for_day(day_num: int, carry_excess: int) -> int:
	var quotas: Array = Config.CAMPAIGN["base_quotas"]
	var idx: int = clampi(day_num - 1, 0, quotas.size() - 1)
	var base_q: float = float(quotas[idx])
	var diff_key: String = str(rules.get("difficulty", "normal"))
	var diff_mult: float = float(Config.DIFFICULTIES.get(diff_key, {"quota_growth_mult": 1.0})["quota_growth_mult"])
	var carry: float = float(carry_excess) * float(Config.CAMPAIGN["excess_carry_factor"])
	return int(round(base_q * diff_mult + carry))

func _roll_daily_challenge() -> void:
	var rng := SeededRNG.new(day_seed).fork("challenge")
	challenge = rng.pick(Config.CHALLENGES).duplicate(true)

func _rebuild_floor_layout_and_machines() -> void:
	var n: int = maxi(1, players.size())
	floor_layout = FloorLayout.generate(day_seed, n)
	var fc: Dictionary = Config.get_floor_config(floor_num)
	var min_bet: int = int(fc["min_bet"])
	machines = {}
	for m in floor_layout["machines"]:
		var mid: String = str(m["id"])
		machines[mid] = {
			"saved_bet": min_bet,
			"choice": null,
			"round_state": "IDLE",
		}

func _ensure_machine(machine_id: String) -> Dictionary:
	if machines.has(machine_id):
		return machines[machine_id]
	var fc: Dictionary = Config.get_floor_config(floor_num)
	return {
		"saved_bet": int(fc["min_bet"]),
		"choice": null,
		"round_state": "IDLE",
	}

func _ensure_player_stats(player_id: String, player_name: String) -> Dictionary:
	if player_stats.has(player_id):
		var existing: Dictionary = player_stats[player_id]
		if not player_name.is_empty():
			existing["name"] = player_name
		return existing
	var fresh := {
		"id": player_id,
		"name": player_name if not player_name.is_empty() else "Player",
		"day_bets": 0,
		"day_wagered": 0,
		"day_won": 0,
		"day_net": 0,
		"run_bets": 0,
		"run_wagered": 0,
		"run_won": 0,
		"run_net": 0,
	}
	player_stats[player_id] = fresh
	return fresh

func _reset_daily_player_stats() -> void:
	for pid in player_stats.keys():
		var st: Dictionary = player_stats[pid]
		st["day_bets"] = 0
		st["day_wagered"] = 0
		st["day_won"] = 0
		st["day_net"] = 0
		player_stats[pid] = st
