extends SceneTree

var failures: Array[String] = []

func _assert(cond: bool, msg: String) -> void:
	if not cond:
		failures.append(msg)
		printerr("[FAIL] " + msg)

func _initialize() -> void:
	print("=== Shark's Paradise Floor 1 & Floor 2 Logic + Controller Test Suite ===")
	_test_f1_upgrades()
	_test_penguin_cross()
	_test_crash()
	_test_hilo()
	_test_keno()
	_test_plinko()
	_test_money_wheel()
	_test_controllers_contract()
	_test_strings_f1_f2_csv()

	if failures.is_empty():
		print("ALL F1+F2 TESTS PASSED")
		quit(0)
	else:
		printerr("F1+F2 TESTS FAILED: %d failure(s)" % failures.size())
		quit(1)

func _test_f1_upgrades() -> void:
	# 1. Roulette multi-spot + single-spot resolve
	var r1 := SeededRNG.new("f1-roulette-multi")
	var r2 := SeededRNG.new("f1-roulette-multi")
	var multi_bets := RouletteLogic.normalize_choice_to_bets(100, ["red", "num:0", "dozen1"])
	_assert(int(multi_bets["red"]) + int(multi_bets["num:0"]) + int(multi_bets["dozen1"]) == 100, "Roulette multi-spot split sums to wager")
	var out1 := RouletteLogic.resolve(100, ["red", "num:0", "dozen1"], r1)
	var out2 := RouletteLogic.resolve(100, ["red", "num:0", "dozen1"], r2)
	_assert(int(out1["pocket_index"]) == int(out2["pocket_index"]) and int(out1["payout"]) == int(out2["payout"]), "Roulette multi-spot deterministic")

	# 2. Wheel of Fortune direct multiplier (no pre-pick)
	var w_rng := SeededRNG.new("f1-wof-direct")
	var seen_mults: Dictionary = {}
	for _i in range(200):
		var out := WheelOfFortuneLogic.resolve(100, null, w_rng)
		var seg: Dictionary = WheelOfFortuneLogic.WOF_SEGMENTS[int(out["segment_index"])]
		var exp_pay := int(floor(100.0 * float(seg["mult"]) + 0.5))
		_assert(int(out["payout"]) == exp_pay, "WoF payout mismatch")
		seen_mults[str(seg["id"])] = true
	_assert(seen_mults.has("0x") and seen_mults.has("0.1x") and seen_mults.has("0.5x"), "WoF hits partial/zero multipliers directly")

	# 3. Street Craps interactive step-by-step POINT phase
	var c_rng := SeededRNG.new("f1-craps-steps")
	var saw_point := false
	for _i in range(80):
		var st := StreetCrapsLogic.start_round(100, "pass", c_rng)
		if not bool(st["auto_settle"]):
			saw_point = true
			var state: Dictionary = st["state"]
			var guard := 0
			var finished := false
			while not finished and guard < 40:
				guard += 1
				var step_res := StreetCrapsLogic.step_round(state, "roll", {}, c_rng)
				state = step_res["state"]
				finished = bool(step_res["finished"])
				if finished:
					var out: Dictionary = step_res["outcome"]
					_assert(str(out["status"]) in ["WIN", "LOSE"], "Craps point resolves to WIN or LOSE")
			_assert(finished, "Craps point round finishes")
	_assert(saw_point, "Craps interactive POINT phase exercised")

	# 4. Blackjack multi-step start_round / step_round
	var bj_rng := SeededRNG.new("f1-bj-steps")
	for i in range(40):
		var st := BlackjackLogic.start_round(100, null, bj_rng)
		if not bool(st["auto_settle"]):
			var act := "stand" if i % 3 == 0 else ("double" if i % 3 == 1 else "hit")
			var sr := BlackjackLogic.step_round(st["state"], act, {}, bj_rng)
			if not bool(sr["finished"]):
				sr = BlackjackLogic.step_round(sr["state"], "stand", {}, bj_rng)
			_assert(bool(sr["finished"]), "Blackjack round completes after stand/double")
			_assert(sr["outcome"].has("payout"), "Blackjack outcome has payout")

	# 5. Duck Race & Slots resolve() wrappers
	var dr_out := DuckRaceLogic.resolve(100, 2, SeededRNG.new("f1-dr"))
	_assert(int(dr_out["picked_lane"]) == 2 and dr_out.has("payout"), "DuckRace resolve works")
	var sl_out := SlotsLogic.resolve(100, null, SeededRNG.new("f1-sl"))
	_assert(sl_out.has("stops") and sl_out.has("payout"), "Slots resolve works")
	print("[OK] Floor 1 upgraded logic verified")

func _test_penguin_cross() -> void:
	var rng := SeededRNG.new("audit-penguin-cross-200")
	for i in range(200):
		var rolled := PenguinCrossLogic.roll_run(rng)
		var max_safe := int(rolled["max_safe_steps"])
		var desired := 1 + (i % 6)
		var cur := 0
		var cracked := false
		var payout := 0
		while cur < desired and not cracked:
			cur += 1
			var res := PenguinCrossLogic.evaluate_step(max_safe, cur, 100)
			if not bool(res["safe"]):
				cracked = true
				payout = 0
			else:
				payout = int(res["current_value"])
		var exp_cracked := desired > max_safe
		var exp_payout := 0 if exp_cracked else int(floor(100.0 * float(PenguinCrossLogic.PENGUIN_STEPS[desired - 1]["mult"]) + 0.5))
		_assert(cracked == exp_cracked and payout == exp_payout, "PenguinCross round %d mismatch" % i)

	# Multi-step start_round + step_round determinism
	var s1 := PenguinCrossLogic.start_round(250, null, SeededRNG.new("pc-det"))
	var s2 := PenguinCrossLogic.start_round(250, null, SeededRNG.new("pc-det"))
	_assert(int(s1["state"]["max_safe_steps"]) == int(s2["state"]["max_safe_steps"]), "PenguinCross start_round deterministic")
	if not bool(s1["auto_settle"]):
		var co := PenguinCrossLogic.step_round(s1["state"], "cashout", {}, SeededRNG.new("pc-det"))
		_assert(bool(co["finished"]) and int(co["outcome"]["payout"]) == int(floor(250.0 * 1.3 + 0.5)), "PenguinCross step 1 cashout exact")
	print("[OK] PenguinCrossLogic 200 rounds + multi-step verified")

func _test_crash() -> void:
	var rng := SeededRNG.new("audit-crash-200")
	for i in range(200):
		var cp := CrashLogic.roll_crash_point(rng)
		var ct := CrashLogic.time_for_multiplier(cp)
		var try_cash := (i % 2 == 0)
		var cash_t := maxf(0.05, ct * 0.65) if try_cash else (ct + 0.5)
		var live_m := CrashLogic.multiplier_at_time(cash_t)
		var actual_cash: Variant = live_m if cash_t < ct else null
		var out := CrashLogic.settle_outcome(100, cp, actual_cash)
		if actual_cash != null and float(actual_cash) < cp:
			_assert(not bool(out["crashed"]) and int(out["payout"]) == int(floor(100.0 * float(actual_cash) + 0.5)), "Crash cashout mismatch at %d" % i)
		else:
			_assert(bool(out["crashed"]) and int(out["payout"]) == 0, "Crash bust mismatch at %d" % i)

	var st1 := CrashLogic.start_round(500, null, SeededRNG.new("crash-det"))
	var st2 := CrashLogic.start_round(500, null, SeededRNG.new("crash-det"))
	_assert(absf(float(st1["state"]["crash_point"]) - float(st2["state"]["crash_point"])) < 1e-9, "Crash start_round deterministic")
	print("[OK] CrashLogic 200 rounds + determinism verified")

func _test_hilo() -> void:
	# Verify default 50:50 -> 1.94x : 1.94x
	var odds50 := HiLoLogic.get_odds(50)
	_assert(int(odds50["low_chance"]) == 50 and int(odds50["high_chance"]) == 50, "HiLo default 50:50")
	_assert(absf(float(odds50["low_mult"]) - 1.94) < 1e-6 and absf(float(odds50["high_mult"]) - 1.94) < 1e-6, "HiLo 50:50 = 1.94x:1.94x")
	# Verify dynamic scaling at 25:75 -> 3.88x : 1.29x
	var odds25 := HiLoLogic.get_odds(25)
	_assert(absf(float(odds25["low_mult"]) - 3.88) < 1e-6 and absf(float(odds25["high_mult"]) - 1.29) < 1e-6, "HiLo 25:75 scales dynamically")

	var rng := SeededRNG.new("audit-hilo-200")
	var dials := [5, 20, 35, 50, 65, 80, 95]
	for i in range(200):
		var dial: int = dials[i % dials.size()]
		var side := "high" if i % 2 == 0 else "low"
		var res := HiLoLogic.resolve(100, {"dial": dial, "side": side}, rng)
		var odds := HiLoLogic.get_odds(dial)
		var exp_win := (float(res["roll"]) > float(dial)) if side == "high" else (float(res["roll"]) < float(dial))
		var exp_mult := float(odds["high_mult"]) if side == "high" else float(odds["low_mult"])
		var exp_pay := int(floor(100.0 * exp_mult + 0.5)) if exp_win else 0
		_assert(bool(res["won"]) == exp_win and int(res["payout"]) == exp_pay, "HiLo round %d mismatch" % i)
		_assert(int(odds["low_chance"]) + int(odds["high_chance"]) == 100, "HiLo chances sum to 100")
	print("[OK] HiLoLogic 200 rounds + 50:50=1.94x + dynamic scaling verified")

func _test_keno() -> void:
	var rng := SeededRNG.new("audit-keno-200")
	for i in range(200):
		var pick_cnt := 1 + (i % 5)
		var picks: Array = []
		for k in range(pick_cnt):
			picks.append(1 + ((i + k * 3) % 20))
		var out := KenoLogic.resolve(100, picks, rng)
		var drawn: Array = out["drawn"]
		_assert(drawn.size() == 5, "Keno draws 5 balls")
		var uniq := {}
		for n in drawn:
			_assert(int(n) >= 1 and int(n) <= 20 and not uniq.has(n), "Keno drawn balls unique in 1..20")
			uniq[n] = true
		var hits := 0
		for p in out["picks"]:
			if uniq.has(p):
				hits += 1
		var tbl: Array = KenoLogic.PAYOUTS[out["picks"].size()]
		var exp_pay := int(floor(100.0 * float(tbl[hits]) + 0.5))
		_assert(int(out["hits"]) == hits and int(out["payout"]) == exp_pay, "Keno round %d mismatch" % i)
	print("[OK] KenoLogic 200 rounds (4x5=20 board) verified")

func _test_plinko() -> void:
	var rng := SeededRNG.new("audit-plinko-200")
	var risks: Array[String] = ["LOW", "MED", "HIGH"]
	for i in range(200):
		var r: String = risks[i % 3]
		var out := PlinkoLogic.resolve(100, r, rng)
		var vis_bin := PlinkoLogic.bin_index_from_path(out["path"])
		var mode := PlinkoLogic.get_mode(r)
		var exp_mult := float(mode["mults"][vis_bin])
		var exp_pay := int(floor(100.0 * exp_mult + 0.5))
		_assert(vis_bin == int(out["bin_index"]) and absf(float(out["mult"]) - exp_mult) < 1e-6 and int(out["payout"]) == exp_pay, "Plinko round %d mismatch" % i)
	print("[OK] PlinkoLogic 200 rounds (8-row pyramid) verified")

func _test_money_wheel() -> void:
	var rng := SeededRNG.new("audit-money-wheel-200")
	var cols: Array[String] = ["green", "blue", "purple", "gold"]
	for i in range(200):
		var pick: String = cols[i % 4]
		var out := MoneyWheelLogic.resolve(50, pick, rng)
		var seg_idx := int(out["segment_index"])
		var revs := rng.int_range(4, 9)
		var final_z := MoneyWheelLogic.target_wheel_z_for_segment(seg_idx) - float(revs) * TAU
		var vis_idx := MoneyWheelLogic.segment_index_from_z(final_z)
		_assert(vis_idx == seg_idx, "MoneyWheel Z round-trip mismatch at %d" % i)
		var seg := MoneyWheelLogic.get_segment(seg_idx)
		var exp_pay := int(floor(50.0 * float(seg["mult"]) + 0.5)) if str(seg["id"]) == pick else 0
		_assert(int(out["payout"]) == exp_pay, "MoneyWheel payout mismatch at %d" % i)
	print("[OK] MoneyWheelLogic 200 rounds (24 segments) verified")

func _test_controllers_contract() -> void:
	var required_methods := [
		"setup", "get_default_choice", "needs_choice", "has_valid_choice",
		"get_bet_button_key", "apply_choice_visual", "on_round_start",
		"on_round_step", "on_round_end", "tick", "refresh_language",
	]
	var ctrl_paths := [
		"res://machines/controllers/roulette_controller.gd",
		"res://machines/controllers/wheel_of_fortune_controller.gd",
		"res://machines/controllers/duck_race_controller.gd",
		"res://machines/controllers/blackjack_controller.gd",
		"res://machines/controllers/slots_controller.gd",
		"res://machines/controllers/street_craps_controller.gd",
		"res://machines/controllers/penguin_cross_controller.gd",
		"res://machines/controllers/crash_controller.gd",
		"res://machines/controllers/hilo_controller.gd",
		"res://machines/controllers/keno_controller.gd",
		"res://machines/controllers/plinko_controller.gd",
		"res://machines/controllers/money_wheel_controller.gd",
	]
	for p in ctrl_paths:
		var scr := load(p) as GDScript
		_assert(scr != null and scr.can_instantiate(), "Controller script failed to load/compile: " + p)
		if scr == null or not scr.can_instantiate():
			continue
		var inst: Node = scr.new()
		_assert(inst != null and inst is Node, "Controller must extend Node: " + p)
		for m in required_methods:
			_assert(inst.has_method(m), "Controller %s missing method %s" % [p, m])
		inst.free()
	print("[OK] All 12 modular controllers loaded & contract verified")

func _test_strings_f1_f2_csv() -> void:
	var f := FileAccess.open("res://../docs/strings_f1_f2.csv", FileAccess.READ)
	_assert(f != null, "docs/strings_f1_f2.csv must exist")
	if f == null:
		return
	var header := f.get_csv_line()
	_assert(header.size() >= 3 and header[0] == "key" and header[1] == "en" and header[2] == "zh_CN", "CSV header key,en,zh_CN")
	var en_word_re := RegEx.new()
	en_word_re.compile("[A-Za-z]{2,}")
	var count := 0
	while not f.eof_reached():
		var row := f.get_csv_line()
		if row.size() < 3 or row[0].strip_edges().is_empty():
			continue
		count += 1
		var k := row[0].strip_edges()
		var zh := row[2].strip_edges()
		var m := en_word_re.search(zh)
		_assert(m == null, "zh_CN for '%s' contains English '%s': %s" % [k, m.get_string() if m else "", zh])
	f.close()
	_assert(count >= 35, "Expected >= 35 strings in docs/strings_f1_f2.csv, got %d" % count)
	print("[OK] docs/strings_f1_f2.csv (%d keys) pure zh_CN verified" % count)
