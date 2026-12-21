extends Node

signal state_changed
signal appearance_changed
signal bank_changed(bank: int, tickets: int, delta: int, reason: String, by_player: String)
signal phase_changed(new_phase: String)
signal machine_state_changed(machine_id: String, mstate: Dictionary)
signal timer_expired

# Authority mode: true when solo/offline or host; false when guest
var network_role: String = "solo" # "solo" | "host" | "guest"
var local_peer_id: int = 1
var local_player_name: String = ""
var has_custom_player_name: bool = false
var _auto_player_name: String = ""
var local_color_hex: String = "#EFA3B4"
var local_hat: String = "none"
var local_outfit: String = "none"
var local_accessory: String = "none"
var local_neck_accessory: String = "none"
var room_code: String = ""
var ui_modal_open: bool = false
var quality_preset: String = "medium" # low | medium | high

# Persistent subsystems (survive scene changes)
var item_manager: ItemManager = null
var body_effects: BodyPartEffects = null

# Host-owned shared state
var phase: String = "main_menu" # main_menu | lobby | casino_entrance | elevator | casino | summary | punishment | burial_pit | day13
var entrance_mode: String = "arrive" # arrive | return_early | return_timeout
var elevator_mode: String = "up" # up | switch | down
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
var challenge_rerolls: int = 0
var shop_stock: Array = []
var shop_rerolls: int = 0
var purchased_for_elevator: Array = []
var sketchy_collected: bool = false
var taser_machines: Dictionary = {} # machine_id -> float mult
var golden_chip_machine: String = ""
var golden_chip_armed: bool = false
var floor_layout: Dictionary = {}
var machines: Dictionary = {} # machine_id -> { "saved_bet": int, "choice": Variant, "round_state": String }
var player_stats: Dictionary = {} # player_id (String) -> { ... }
var players: Dictionary = {} # peer_id (int) -> { "id", "name", "color", "hat", "outfit", "accessory", "neck_accessory", "body_parts", "phase", "is_host" }
var last_summary: Dictionary = {}
var rules: Dictionary = {}

# Daily challenge progress tracking (host-owned)
var _win_streak: int = 0
var _games_played_today: Dictionary = {}

func _ready() -> void:
	rules = Config.DEFAULT_RULES.duplicate(true)
	_init_player_name()
	ensure_subsystems()

func _init_player_name() -> void:
	var saved := SaveManager.load_custom_player_name()
	if not saved.is_empty():
		local_player_name = saved
		has_custom_player_name = true
	else:
		_auto_player_name = SaveManager.generate_random_player_name(tr("player.default_prefix"))
		local_player_name = _auto_player_name
		has_custom_player_name = false

func set_player_name_from_input(raw_name: String) -> String:
	var clean := raw_name.strip_edges()
	if clean.length() > 24:
		clean = clean.left(24)
	if clean.is_empty():
		if _auto_player_name.is_empty():
			_auto_player_name = SaveManager.generate_random_player_name(tr("player.default_prefix"))
		local_player_name = _auto_player_name
		has_custom_player_name = false
		return local_player_name
	local_player_name = clean
	if has_custom_player_name or clean != _auto_player_name:
		has_custom_player_name = true
		SaveManager.save_custom_player_name(clean)
	return local_player_name

func ensure_subsystems() -> void:
	if body_effects == null:
		body_effects = BodyPartEffects.new()
		body_effects.name = "BodyPartEffects"
		add_child(body_effects)
		body_effects.body_parts_changed.connect(func(_p): appearance_changed.emit(); state_changed.emit())
	if item_manager == null:
		item_manager = ItemManager.new()
		item_manager.name = "ItemManager"
		add_child(item_manager)
		item_manager.configure("boot", body_effects, null)
		item_manager.taser_applied.connect(_on_item_taser_applied)
		item_manager.golden_chip_changed.connect(_on_item_golden_chip_changed)
		item_manager.inventory_changed.connect(func(): state_changed.emit())

func is_authority() -> bool:
	return network_role != "guest"

func assert_authority(action_name: String) -> bool:
	if is_authority():
		return true
	push_error("[AuthorityViolation] Guest attempted to mutate shared state via '%s'" % action_name)
	return false

func get_local_appearance() -> Dictionary:
	return {
		"color": local_color_hex,
		"hat": local_hat,
		"outfit": local_outfit,
		"accessory": local_accessory,
		"neck_accessory": local_neck_accessory,
		"body_parts": body_effects.to_dict() if body_effects != null else {"eye": true, "mouth": true, "body": true},
	}

func start_new_run(player_name: String = "", custom_rules: Dictionary = {}) -> void:
	if not assert_authority("start_new_run"):
		return
	ensure_subsystems()
	if not player_name.strip_edges().is_empty():
		local_player_name = player_name.strip_edges()
	elif local_player_name.is_empty():
		_init_player_name()
	rules = Config.DEFAULT_RULES.duplicate(true)
	for k in custom_rules.keys():
		rules[k] = custom_rules[k]

	day = 1
	floor_num = 1
	entrance_mode = "arrive"
	elevator_mode = "up"
	bank = int(rules["starting_money"])
	day_start_bank = bank
	tickets = int(rules["starting_tickets"])
	quota = _compute_quota_for_day(day, bank)
	day_seed = SeededRNG.generate_day_seed(day)
	timer_remaining = float(rules["timer_seconds"])
	timer_running = false
	phone_answered = false
	challenge_rerolls = 0
	shop_rerolls = 0
	purchased_for_elevator = []
	sketchy_collected = false
	taser_machines = {}
	golden_chip_machine = ""
	golden_chip_armed = false
	_win_streak = 0
	_games_played_today = {}
	last_summary = {}
	player_stats = {}
	_ensure_player_stats(str(local_peer_id), local_player_name)

	if body_effects != null:
		body_effects.reset_all_parts()
	if item_manager != null:
		item_manager.reset_run()
		item_manager.configure(day_seed, body_effects, null)

	_roll_daily_challenge()
	_roll_shop_stock()
	_rebuild_floor_layout_and_machines()
	phase = "lobby"
	phase_changed.emit(phase)
	state_changed.emit()
	auto_save()

func answer_phone() -> bool:
	if not assert_authority("answer_phone"):
		return false
	if phone_answered:
		return false
	phone_answered = true
	state_changed.emit()
	auto_save()
	return true

func reroll_challenge() -> bool:
	if not assert_authority("reroll_challenge"):
		return false
	var cost: int = int(Config.CAMPAIGN.get("challenge_reroll_cost", 1))
	if tickets < cost:
		return false
	tickets -= cost
	challenge_rerolls += 1
	_roll_daily_challenge()
	bank_changed.emit(bank, tickets, 0, "challenge_reroll", local_player_name)
	state_changed.emit()
	return true

func enter_casino_entrance(mode: String = "arrive") -> void:
	if not assert_authority("enter_casino_entrance"):
		return
	entrance_mode = mode
	timer_running = false
	phase = "casino_entrance"
	phase_changed.emit(phase)
	state_changed.emit()

func enter_elevator() -> void:
	enter_elevator_mode("up")

func enter_elevator_mode(mode: String = "up") -> void:
	if not assert_authority("enter_elevator"):
		return
	elevator_mode = mode
	phase = "elevator"
	if mode == "up":
		sketchy_collected = false
	timer_running = false
	phase_changed.emit(phase)
	state_changed.emit()

func select_floor(target_floor: int) -> void:
	if not assert_authority("select_floor"):
		return
	floor_num = FloorThemes.clamp_floor(target_floor)
	_rebuild_floor_layout_and_machines()
	state_changed.emit()

func enter_burial_pit() -> void:
	if not assert_authority("enter_burial_pit"):
		return
	timer_running = false
	phase = "burial_pit"
	phase_changed.emit(phase)
	state_changed.emit()

func is_quota_met() -> bool:
	return bank >= quota and bank > 0

func is_bankrupt() -> bool:
	return bank <= 0

func get_max_unlocked_floor() -> int:
	return FloorThemes.day_to_floor(day)

func enter_casino(resume_day: bool = false) -> void:
	if not assert_authority("enter_casino"):
		return
	if not resume_day:
		day_start_bank = bank
		taser_machines = {}
		golden_chip_machine = ""
		golden_chip_armed = false
		_win_streak = 0
		_games_played_today = {}
		_reset_daily_player_stats()
		if item_manager != null:
			item_manager.reset_day_effects()
			item_manager.configure(day_seed, body_effects, null)
		timer_remaining = float(rules["timer_seconds"])
	_rebuild_floor_layout_and_machines()
	timer_running = bool(rules["timer_enabled"])
	phase = "casino"
	phase_changed.emit(phase)
	state_changed.emit()
	auto_save()

func jump_to_floor(target_floor: int) -> void:
	if not assert_authority("jump_to_floor"):
		return
	var fl := FloorThemes.clamp_floor(target_floor)
	floor_num = fl
	day = (fl - 1) * int(Config.CAMPAIGN["days_per_floor"]) + 1
	day_seed = SeededRNG.generate_day_seed(day)
	var fc := Config.get_floor_config(floor_num)
	var floor_min := int(fc["min_bet"])
	if bank < floor_min * 4:
		bank = floor_min * 10
	quota = _compute_quota_for_day(day, bank)
	var dyn_min := get_effective_min_bet()
	if bank < dyn_min * 4:
		bank = dyn_min * 10
	enter_casino()

func jump_to_day13() -> void:
	if not assert_authority("jump_to_day13"):
		return
	day = int(Config.CAMPAIGN["final_day"])
	floor_num = 4
	timer_running = false
	if bank < int(Config.CAMPAIGN["final_debt"]):
		bank = int(Config.CAMPAIGN["final_debt"])
	phase = "day13"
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

static func _round_nice_money(raw_val: float, min_val: int = 10) -> int:
	if raw_val <= float(min_val):
		return min_val
	var mag := pow(10.0, floor(log(raw_val) / log(10.0)))
	var norm := raw_val / mag
	var snapped := 1.0
	if norm < 1.25:
		snapped = 1.0
	elif norm < 1.75:
		snapped = 1.5
	elif norm < 2.25:
		snapped = 2.0
	elif norm < 2.75:
		snapped = 2.5
	elif norm < 3.5:
		snapped = 3.0
	elif norm < 4.5:
		snapped = 4.0
	elif norm < 5.75:
		snapped = 5.0
	elif norm < 7.0:
		snapped = 6.0
	elif norm < 8.75:
		snapped = 7.5
	else:
		snapped = 10.0
	return maxi(min_val, int(round(snapped * mag)))

static func compute_bet_limits_for_quota(target_quota: int, fl: int = 1) -> Dictionary:
	var q: float = float(maxi(500, target_quota))
	var fl_clamped := FloorThemes.clamp_floor(fl)
	var floor_mults := {1: 1.0, 2: 1.25, 3: 1.5, 4: 2.0}
	var fm: float = float(floor_mults.get(fl_clamped, 1.0))
	var min_b: int = _round_nice_money(q * 0.04 * fm, 10)
	var max_b: int = _round_nice_money(q * 0.80 * fm, min_b * 10)
	max_b = maxi(max_b, min_b * 10)
	return {
		"min_bet": min_b,
		"max_bet": max_b,
	}

func get_bet_limits_for_floor(fl: int = -1) -> Dictionary:
	var use_fl := floor_num if fl <= 0 else fl
	return compute_bet_limits_for_quota(quota, use_fl)

func compute_machine_min_bet(machine_id: String, game_type: String = "", target_quota: int = -1, fl: int = -1) -> int:
	var use_fl: int = floor_num if fl <= 0 else fl
	var use_q: int = quota if target_quota <= 0 else target_quota
	var base_min: int = int(compute_bet_limits_for_quota(use_q, use_fl)["min_bet"])
	if machine_id.is_empty():
		return base_min
	var penny_min: int = 1 if base_min <= 100 else _round_nice_money(float(base_min) * 0.02, 1)
	var low_min: int = 10 if base_min <= 100 else _round_nice_money(float(base_min) * 0.20, 5)
	var high_mult: float = 1.5 if game_type in ["slots", "plinko", "keno", "wheel_of_fortune", "duck_race", "hilo", "penguin_cross"] else 2.0
	var high_min: int = _round_nice_money(float(base_min) * high_mult, 10)
	var rng := SeededRNG.new("%s::minbet::%s" % [day_seed, machine_id])
	var r: float = rng.next()
	if game_type in ["slots", "plinko", "keno", "wheel_of_fortune", "duck_race", "hilo", "penguin_cross"]:
		if r < 0.30:
			return penny_min
		elif r < 0.65:
			return low_min
		elif r < 0.90:
			return base_min
		return high_min
	else:
		if r < 0.15:
			return penny_min
		elif r < 0.45:
			return low_min
		elif r < 0.85:
			return base_min
		return high_min

func get_effective_min_bet(machine_id: String = "") -> int:
	if not machine_id.is_empty() and machines.has(machine_id):
		var m: Dictionary = machines[machine_id]
		if m.has("min_bet") and int(m["min_bet"]) > 0:
			return int(m["min_bet"])
	return int(get_bet_limits_for_floor(floor_num)["min_bet"])

func get_effective_max_bet(machine_id: String) -> int:
	var base_max: int = int(get_bet_limits_for_floor(floor_num)["max_bet"])
	if taser_machines.has(machine_id):
		return int(round(float(base_max) * float(taser_machines[machine_id])))
	if item_manager != null:
		return item_manager.get_effective_max_bet(machine_id, base_max)
	return base_max

func set_machine_saved_bet(machine_id: String, amount: int) -> Dictionary:
	if not assert_authority("set_machine_saved_bet"):
		return {}
	var min_bet: int = get_effective_min_bet(machine_id)
	var max_bet: int = get_effective_max_bet(machine_id)
	# Allow sub-min_bet all-in when 0 < bank < min_bet so players are never softlocked with unusable cash
	var eff_min: int = mini(min_bet, bank) if (bank > 0 and bank < min_bet) else min_bet
	var clamped: int = clampi(amount, eff_min, max_bet)
	var clamp_note := ""
	if amount < eff_min:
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

func check_daily_challenge_progress(game_type: String, wager: int, payout: int, loss_avoided: bool = false) -> void:
	if not is_authority() or challenge.is_empty() or bool(challenge.get("completed", false)):
		return
	var won := payout > wager
	if won:
		_win_streak += 1
	elif payout < wager and not loss_avoided:
		_win_streak = 0
	_games_played_today[game_type] = true

	var cid := str(challenge.get("id", ""))
	var done := false
	match cid:
		"win_streak_3":
			done = _win_streak >= 3
		"high_roller":
			done = won and wager >= 300
		"variety_3":
			done = _games_played_today.size() >= 3
		"fast_clear":
			done = bank >= quota and timer_remaining >= 120.0
	if done:
		challenge["completed"] = true
		add_tickets(int(challenge.get("reward_tickets", 2)), "challenge")

func apply_time_machine_rewind(snap: Dictionary) -> void:
	if not assert_authority("apply_time_machine_rewind"):
		return
	if snap.is_empty():
		return
	var prev_bank := bank
	bank = maxi(0, int(snap.get("bank", bank)))
	timer_remaining = maxf(0.0, float(snap.get("timer_remaining", timer_remaining)))
	if snap.has("player_stats") and typeof(snap["player_stats"]) == TYPE_DICTIONARY:
		player_stats = (snap["player_stats"] as Dictionary).duplicate(true)
	bank_changed.emit(bank, tickets, bank - prev_bank, "time_machine", local_player_name)
	state_changed.emit()

func tick_timer(delta: float) -> void:
	if not is_authority():
		return
	if phase != "casino" or not timer_running:
		return
	timer_remaining = maxf(0.0, timer_remaining - delta)
	if timer_remaining <= 0.0:
		timer_running = false
		timer_expired.emit()

func settle_day(reason: String = "timer") -> Dictionary:
	if not assert_authority("settle_day"):
		return {}
	if not (phase in ["casino", "casino_entrance"]):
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
	if met:
		auto_save()
	return last_summary

func advance_next_day() -> void:
	if not assert_authority("advance_next_day"):
		return
	var carry_excess: int = int(last_summary.get("excess_amount", 0))
	day += 1
	if FloorThemes.is_penthouse_ending_day(day, bool(rules.get("endless_mode", false))):
		floor_num = 4
		timer_running = false
		phase = "day13"
		phase_changed.emit(phase)
		state_changed.emit()
		return

	floor_num = FloorThemes.day_to_floor(day)
	quota = _compute_quota_for_day(day, bank)
	day_seed = SeededRNG.generate_day_seed(day)
	phone_answered = false
	challenge_rerolls = 0
	shop_rerolls = 0
	sketchy_collected = false
	taser_machines = {}
	golden_chip_machine = ""
	golden_chip_armed = false
	_win_streak = 0
	_games_played_today = {}
	timer_remaining = float(rules["timer_seconds"])
	timer_running = false
	if item_manager != null:
		item_manager.reset_day_effects()
		item_manager.configure(day_seed, body_effects, null)
	_roll_daily_challenge()
	_roll_shop_stock()
	_rebuild_floor_layout_and_machines()
	phase = "lobby"
	phase_changed.emit(phase)
	state_changed.emit()
	auto_save()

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
		"entrance_mode": entrance_mode,
		"elevator_mode": elevator_mode,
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
		"challenge_rerolls": challenge_rerolls,
		"shop_stock": shop_stock.duplicate(true),
		"shop_rerolls": shop_rerolls,
		"purchased_for_elevator": purchased_for_elevator.duplicate(true),
		"sketchy_collected": sketchy_collected,
		"taser_machines": taser_machines.duplicate(true),
		"golden_chip_machine": golden_chip_machine,
		"golden_chip_armed": golden_chip_armed,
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
	entrance_mode = str(snap.get("entrance_mode", entrance_mode))
	elevator_mode = str(snap.get("elevator_mode", elevator_mode))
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
	challenge_rerolls = int(snap.get("challenge_rerolls", challenge_rerolls))
	shop_rerolls = int(snap.get("shop_rerolls", shop_rerolls))
	sketchy_collected = bool(snap.get("sketchy_collected", sketchy_collected))
	golden_chip_machine = str(snap.get("golden_chip_machine", golden_chip_machine))
	golden_chip_armed = bool(snap.get("golden_chip_armed", golden_chip_armed))
	if snap.has("challenge"):
		challenge = snap["challenge"].duplicate(true)
	if snap.has("shop_stock"):
		shop_stock = snap["shop_stock"].duplicate(true)
	if snap.has("purchased_for_elevator"):
		purchased_for_elevator = snap["purchased_for_elevator"].duplicate(true)
	if snap.has("taser_machines"):
		taser_machines = snap["taser_machines"].duplicate(true)
		if item_manager != null:
			item_manager.taser_machines = taser_machines.duplicate(true)
	if item_manager != null:
		item_manager.golden_chip_armed = golden_chip_armed
		item_manager.golden_chip_machine = golden_chip_machine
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

func _on_item_taser_applied(mid: String, mult: float) -> void:
	taser_machines[mid] = mult
	var m := _ensure_machine(mid)
	m["taser_mult"] = mult
	machines[mid] = m
	machine_state_changed.emit(mid, m)
	state_changed.emit()

func _on_item_golden_chip_changed(mid: String, armed: bool) -> void:
	golden_chip_armed = armed
	golden_chip_machine = mid if armed else ""
	if not mid.is_empty():
		var m := _ensure_machine(mid)
		m["golden_chip"] = armed
		machines[mid] = m
		machine_state_changed.emit(mid, m)
	state_changed.emit()

func _compute_quota_for_day(day_num: int, prev_bank: int) -> int:
	# Dynamic quota strictly based on the player's previous day ending balance (never fixed)
	var base_bank: int = maxi(prev_bank, int(rules.get("starting_money", 1000)))
	var rates: Array = Config.CAMPAIGN.get("daily_growth_rates", [1.25, 1.35, 1.45, 1.55, 1.65, 1.75])
	var rate: float = 1.25
	if day_num <= rates.size():
		rate = float(rates[maxi(0, day_num - 1)])
	else:
		rate = minf(3.0, float(rates[rates.size() - 1]) + float(day_num - rates.size()) * 0.15)
	var diff_key: String = str(rules.get("difficulty", "normal"))
	var diff_mult: float = float(Config.DIFFICULTIES.get(diff_key, {"quota_growth_mult": 1.0})["quota_growth_mult"])
	var eff_rate: float = maxf(1.12, 1.0 + (rate - 1.0) * diff_mult)
	var raw: float = float(base_bank) * eff_rate
	var step: int = 50
	if raw >= 1000000.0:
		step = 50000
	elif raw >= 100000.0:
		step = 5000
	elif raw >= 10000.0:
		step = 500
	var rounded: int = int(ceil(raw / float(step))) * step
	return maxi(base_bank + step, rounded)

func _roll_daily_challenge() -> void:
	var rng := SeededRNG.new("%s::challenge::%d" % [day_seed, challenge_rerolls])
	challenge = rng.pick(Config.CHALLENGES).duplicate(true)
	challenge["completed"] = false

func _roll_shop_stock() -> void:
	var rng := SeededRNG.new("%s::shop::%d" % [day_seed, shop_rerolls])
	shop_stock = ItemRegistry.roll_shop_stock(rng, ItemRegistry.SHOP_SHELF_SLOTS)

func _rebuild_floor_layout_and_machines() -> void:
	var n: int = maxi(1, players.size())
	floor_layout = FloorLayout.generate(day_seed, n, floor_num)
	var base_min: int = int(get_bet_limits_for_floor(floor_num)["min_bet"])
	var penny_min: int = 1 if base_min <= 100 else _round_nice_money(float(base_min) * 0.02, 1)
	var low_min: int = 10 if base_min <= 100 else _round_nice_money(float(base_min) * 0.20, 5)
	machines = {}
	var has_penny := false
	var has_low := false
	var ordered_ids: Array[String] = []
	for m in floor_layout["machines"]:
		var mid: String = str(m["id"])
		var gtype: String = str(m.get("game", ""))
		var m_min: int = compute_machine_min_bet(mid, gtype)
		if m_min <= penny_min:
			has_penny = true
		elif m_min <= low_min:
			has_low = true
		ordered_ids.append(mid)
		machines[mid] = {
			"min_bet": m_min,
			"saved_bet": m_min,
			"choice": null,
			"round_state": "IDLE",
		}
	# Guarantee every floor has at least one ultra-low penny machine ($1 on F1) and one low-stakes machine ($10 on F1)
	if not has_penny and ordered_ids.size() >= 1:
		var first_id: String = ordered_ids[0]
		machines[first_id]["min_bet"] = penny_min
		machines[first_id]["saved_bet"] = penny_min
	if not has_low and ordered_ids.size() >= 2:
		var second_id: String = ordered_ids[1]
		machines[second_id]["min_bet"] = low_min
		machines[second_id]["saved_bet"] = low_min

func _ensure_machine(machine_id: String) -> Dictionary:
	if machines.has(machine_id):
		return machines[machine_id]
	var m_min: int = compute_machine_min_bet(machine_id)
	return {
		"min_bet": m_min,
		"saved_bet": m_min,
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

# ── Persistent Save / Load ───────────────────────────────────────────────────

func save_to_slot(slot_id: String = "1") -> bool:
	if not is_authority():
		return false
	if phase == "main_menu":
		return false
	ensure_subsystems()
	var safe_phase := phase
	if safe_phase == "summary" or safe_phase == "punishment" or safe_phase == "burial_pit":
		safe_phase = "lobby"
	var snap := to_snapshot()
	snap["phase"] = safe_phase
	# Ensure saved machines are never stuck in PLAYING on reload
	if snap.has("machines") and typeof(snap["machines"]) == TYPE_DICTIONARY:
		var ms: Dictionary = snap["machines"]
		for mid in ms.keys():
			if typeof(ms[mid]) == TYPE_DICTIONARY:
				ms[mid]["round_state"] = "IDLE"
	var payload := {
		"summary": {
			"day": day,
			"floor_num": floor_num,
			"bank": bank,
			"quota": quota,
			"tickets": tickets,
			"phase": safe_phase,
			"player_name": local_player_name,
		},
		"snapshot": snap,
		"inventory": item_manager.to_save_dict() if item_manager != null else {},
		"body_parts": body_effects.to_dict() if body_effects != null else {"eye": true, "mouth": true, "body": true},
		"appearance": {
			"color": local_color_hex,
			"hat": local_hat,
			"outfit": local_outfit,
			"accessory": local_accessory,
			"neck_accessory": local_neck_accessory,
		},
	}
	return SaveManager.save_slot(slot_id, payload)

func auto_save() -> bool:
	if not is_authority():
		return false
	if phase in ["main_menu", "burial_pit", "punishment"]:
		return false
	return save_to_slot("auto")

func load_from_slot(slot_id: String) -> Dictionary:
	if not assert_authority("load_from_slot"):
		return {"ok": false}
	var data := SaveManager.load_slot(slot_id)
	if data.is_empty() or not data.has("snapshot"):
		return {"ok": false}
	ensure_subsystems()
	var snap: Dictionary = data["snapshot"]
	apply_snapshot(snap)
	# Reset any mid-round machine locks safely
	for mid in machines.keys():
		if typeof(machines[mid]) == TYPE_DICTIONARY:
			machines[mid]["round_state"] = "IDLE"
	if data.has("body_parts") and typeof(data["body_parts"]) == TYPE_DICTIONARY and body_effects != null:
		body_effects.from_dict(data["body_parts"])
	if data.has("inventory") and typeof(data["inventory"]) == TYPE_DICTIONARY and item_manager != null:
		item_manager.configure(day_seed, body_effects, null)
		item_manager.from_save_dict(data["inventory"])
	if data.has("appearance") and typeof(data["appearance"]) == TYPE_DICTIONARY:
		var ap: Dictionary = data["appearance"]
		local_color_hex = str(ap.get("color", local_color_hex))
		local_hat = str(ap.get("hat", local_hat))
		local_outfit = str(ap.get("outfit", local_outfit))
		local_accessory = str(ap.get("accessory", local_accessory))
		local_neck_accessory = str(ap.get("neck_accessory", local_neck_accessory))
		appearance_changed.emit()
	if phase == "main_menu" or phase == "summary" or phase == "punishment" or phase == "burial_pit":
		phase = "lobby"
	_ensure_player_stats(str(local_peer_id), local_player_name)
	state_changed.emit()
	phase_changed.emit(phase)
	return {"ok": true, "phase": phase}

static func get_scene_path_for_phase(p: String) -> String:
	match p:
		"casino_entrance":
			return "res://scenes/casino_entrance.tscn"
		"elevator":
			return "res://scenes/elevator.tscn"
		"casino":
			return "res://scenes/casino_floor.tscn"
		"day13":
			return "res://scenes/day13_penthouse.tscn"
		"burial_pit":
			return "res://scenes/burial_pit.tscn"
		_:
			return "res://scenes/lobby.tscn"
