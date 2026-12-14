extends SceneTree

var _failures: Array[String] = []

func _init() -> void:
	call_deferred("_run_all")

func _assert(cond: bool, msg: String) -> void:
	if not cond:
		_failures.append(msg)
		push_error("[FAIL] " + msg)

func _run_all() -> void:
	print("=== Shark's Paradise Floor 3 Logic, Controllers & Floor Themes Test Suite ===")
	_test_dragon_tower()
	_test_poker_1p()
	_test_mine_sweeper()
	_test_baccarat()
	_test_floor_themes()
	_test_controllers_and_models()
	_test_strings_csv()

	if _failures.is_empty():
		print("=== ALL F3/F4 TESTS PASSED (0 failures) ===")
		quit(0)
	else:
		print("=== F3/F4 TESTS FAILED (%d failures) ===" % _failures.size())
		for f in _failures:
			print("  - " + f)
		quit(1)

func _test_dragon_tower() -> void:
	# Determinism check
	var s1 := DragonTowerLogic.start_round(5000, "medium", SeededRNG.new("dt-det-1"))
	var s2 := DragonTowerLogic.start_round(5000, "medium", SeededRNG.new("dt-det-1"))
	_assert(str(s1["state"]["rows"]) == str(s2["state"]["rows"]), "DragonTower determinism failed")

	# 200 seeded rounds across all 3 difficulties
	var rng := SeededRNG.new(202615)
	var diffs := ["easy", "medium", "hard"]
	var wins: int = 0
	for i in range(200):
		var diff: String = diffs[i % diffs.size()]
		var wager: int = 2500 + (i % 5) * 1000
		var init_res := DragonTowerLogic.start_round(wager, diff, rng)
		var state: Dictionary = init_res["state"]
		var cols: int = int(state["cols"])
		var mults: Array = state["mults"]

		# Verify bomb count per row
		var cfg := DragonTowerLogic.get_difficulty_config(diff)
		for row_cells in state["rows"]:
			var bombs := 0
			for cell in row_cells:
				if str(cell) == "bomb":
					bombs += 1
			_assert(bombs == int(cfg["bombs_per_row"]), "DragonTower wrong bomb count for " + diff)

		# Cashout before clearing any row must be rejected
		var early_co := DragonTowerLogic.step_round(state, "cash_out", {}, rng)
		_assert(not bool(early_co["step_data"]["valid"]) and not bool(early_co["finished"]), "DragonTower early cashout should fail")

		var target_rows := rng.int_range(1, 6)
		var finished := false
		var outcome: Dictionary = {}
		for r in range(target_rows):
			var col := rng.int_range(0, cols - 1)
			var step := DragonTowerLogic.step_round(state, "pick", {"row": r, "col": col}, rng)
			state = step["state"]
			_assert(bool(step["step_data"]["valid"]), "DragonTower valid pick rejected")
			if bool(step["finished"]):
				finished = true
				outcome = step["outcome"]
				break
			_assert(absf(float(step["step_data"]["current_mult"]) - float(mults[r])) < 0.001, "DragonTower mult mismatch")

		if not finished:
			var co := DragonTowerLogic.step_round(state, "cash_out", {}, rng)
			_assert(bool(co["finished"]), "DragonTower cashout should finish round")
			outcome = co["outcome"]

		if bool(outcome["won"]):
			wins += 1
			var exp_payout := int(floor(float(wager) * float(outcome["mult"]) + 0.5))
			_assert(int(outcome["payout"]) == exp_payout and exp_payout > wager, "DragonTower win payout mismatch")
		else:
			_assert(int(outcome["payout"]) == 0, "DragonTower bust payout must be 0")

	_assert(wins > 0 and wins < 200, "DragonTower 200 rounds should have mix of wins & busts")
	print("[OK] DragonTowerLogic verified (200 rounds, %d wins)" % wins)

func _test_poker_1p() -> void:
	# Explicit evaluation of all 10 hand categories
	var cases := [
		["royal_flush", 250.0, [["10","♠"],["J","♠"],["Q","♠"],["K","♠"],["A","♠"]]],
		["straight_flush", 50.0, [["5","♥"],["6","♥"],["7","♥"],["8","♥"],["9","♥"]]],
		["four_kind", 25.0, [["K","♠"],["K","♥"],["K","♦"],["K","♣"],["3","♠"]]],
		["full_house", 9.0, [["Q","♠"],["Q","♥"],["Q","♦"],["7","♣"],["7","♠"]]],
		["flush", 6.0, [["2","♦"],["5","♦"],["8","♦"],["J","♦"],["A","♦"]]],
		["straight", 4.0, [["6","♠"],["7","♥"],["8","♦"],["9","♣"],["10","♠"]]],
		["straight", 4.0, [["A","♠"],["2","♥"],["3","♦"],["4","♣"],["5","♠"]]], # wheel straight
		["three_kind", 3.0, [["9","♠"],["9","♥"],["9","♦"],["4","♣"],["K","♠"]]],
		["two_pair", 2.0, [["4","♠"],["4","♥"],["10","♦"],["10","♣"],["A","♠"]]],
		["jacks_better", 1.0, [["J","♠"],["J","♥"],["2","♦"],["6","♣"],["9","♠"]]],
		["high_card", 0.0, [["10","♠"],["10","♥"],["2","♦"],["6","♣"],["9","♠"]]], # low pair = 0x
		["high_card", 0.0, [["2","♠"],["5","♥"],["8","♦"],["J","♣"],["K","♠"]]],
	]
	for tc in cases:
		var cards: Array = []
		for pair in tc[2]:
			cards.append({"rank": pair[0], "suit": pair[1]})
		var ev := Poker1PLogic.evaluate_hand(cards)
		_assert(str(ev["id"]) == str(tc[0]) and absf(float(ev["mult"]) - float(tc[1])) < 0.001,
			"Poker eval mismatch: exp=%s got=%s" % [str(tc[0]), str(ev)])

	# Hold bitmask & toggle_hold + 200 seeded rounds
	var d1 := Poker1PLogic.start_round(1000, null, SeededRNG.new("p1p-det"))
	var d2 := Poker1PLogic.start_round(1000, null, SeededRNG.new("p1p-det"))
	_assert(str(d1["public_init"]["cards"]) == str(d2["public_init"]["cards"]), "Poker1P determinism failed")

	var rng := SeededRNG.new(202614)
	var wins := 0
	for i in range(200):
		var wager := 2500 + (i % 4) * 500
		var init_res := Poker1PLogic.start_round(wager, null, rng)
		var state: Dictionary = init_res["state"]
		var init_cards: Array = init_res["public_init"]["cards"]

		# Hold pairs or J+
		var freq: Dictionary = {}
		for c in init_cards:
			var v := int(c["val"])
			freq[v] = int(freq.get(v, 0)) + 1
		for idx in range(5):
			var v := int(init_cards[idx]["val"])
			if int(freq[v]) >= 2 or v >= 11:
				var hstep := Poker1PLogic.step_round(state, "toggle_hold", {"index": idx}, rng)
				state = hstep["state"]
				_assert(bool(hstep["step_data"]["is_held"]), "Poker toggle_hold should set true")

		var draw_res := Poker1PLogic.step_round(state, "draw", {}, rng)
		_assert(bool(draw_res["finished"]), "Poker draw must finish round")
		var out: Dictionary = draw_res["outcome"]
		var recheck := Poker1PLogic.evaluate_hand(out["final_cards"])
		_assert(str(recheck["id"]) == str(out["hand_id"]), "Poker final hand mismatch")
		var exp_payout := int(floor(float(wager) * float(recheck["mult"]) + 0.5))
		_assert(int(out["payout"]) == exp_payout, "Poker payout mismatch")
		if bool(out["won"]):
			wins += 1

	_assert(wins > 20 and wins < 180, "Poker1P 200 rounds unexpected win count: %d" % wins)
	print("[OK] Poker1PLogic verified (all 10 ranks + 200 rounds, %d wins)" % wins)

func _test_mine_sweeper() -> void:
	# Multiplier monotonicity & 97% RTP math for all 4 options [3, 5, 10, 15]
	for mc in MineSweeperLogic.MINE_OPTIONS:
		var prev := 1.0
		for g in range(1, MineSweeperLogic.TOTAL_TILES - mc + 1):
			var m := MineSweeperLogic.calc_multiplier(g, mc)
			_assert(m > prev, "MineSweeper mult not increasing: mines=%d gems=%d m=%.2f prev=%.2f" % [mc, g, m, prev])
			prev = m
	_assert(absf(MineSweeperLogic.calc_multiplier(1, 5) - 1.21) < 0.01, "MineSweeper 5-mine 1-gem should be 1.21x")

	# Determinism
	var b1 := MineSweeperLogic.start_round(5000, 10, SeededRNG.new("ms-det"))
	var b2 := MineSweeperLogic.start_round(5000, 10, SeededRNG.new("ms-det"))
	_assert(str(b1["state"]["cells"]) == str(b2["state"]["cells"]), "MineSweeper determinism failed")

	# 200 seeded rounds across [3, 5, 10, 15]
	var rng := SeededRNG.new(202616)
	var wins := 0
	for i in range(200):
		var mc: int = MineSweeperLogic.MINE_OPTIONS[i % MineSweeperLogic.MINE_OPTIONS.size()]
		var wager := 2500 + (i % 5) * 1000
		var init_res := MineSweeperLogic.start_round(wager, mc, rng)
		var state: Dictionary = init_res["state"]
		var actual_mines := 0
		for cell in state["cells"]:
			if str(cell) == "mine":
				actual_mines += 1
		_assert(actual_mines == mc, "MineSweeper mine count mismatch: got=%d exp=%d" % [actual_mines, mc])

		var indices: Array = []
		for t in range(MineSweeperLogic.TOTAL_TILES):
			indices.append(t)
		var order := rng.shuffle(indices)
		var picks := rng.int_range(1, 4)
		var finished := false
		var outcome: Dictionary = {}
		for p in range(picks):
			var step := MineSweeperLogic.step_round(state, "pick", {"tile": int(order[p])}, rng)
			state = step["state"]
			_assert(bool(step["step_data"]["valid"]), "MineSweeper valid pick rejected")
			if bool(step["finished"]):
				finished = true
				outcome = step["outcome"]
				break

		if not finished:
			# Duplicate pick should be rejected
			var dup := MineSweeperLogic.step_round(state, "pick", {"tile": int(order[0])}, rng)
			_assert(not bool(dup["step_data"]["valid"]), "MineSweeper duplicate pick should be invalid")
			var co := MineSweeperLogic.step_round(state, "cash_out", {}, rng)
			_assert(bool(co["finished"]), "MineSweeper cashout must finish round")
			outcome = co["outcome"]

		if bool(outcome["won"]):
			wins += 1
			var exp_p := int(floor(float(wager) * float(outcome["mult"]) + 0.5))
			_assert(int(outcome["payout"]) == exp_p and exp_p > wager, "MineSweeper win payout mismatch")
		else:
			_assert(int(outcome["payout"]) == 0, "MineSweeper boom payout must be 0")

	_assert(wins > 0 and wins < 200, "MineSweeper 200 rounds should have mix of wins & booms")
	print("[OK] MineSweeperLogic verified (3/5/10/15 mines + 200 rounds, %d wins)" % wins)

func _test_baccarat() -> void:
	# Authentic Punto Banco Banker 3rd-card tableau checks
	_assert(BaccaratLogic.should_banker_draw(5, -1) == true, "Banker draws on 5 when Player stands")
	_assert(BaccaratLogic.should_banker_draw(6, -1) == false, "Banker stands on 6 when Player stands")
	_assert(BaccaratLogic.should_banker_draw(2, 8) == true, "Banker always draws on 2")
	_assert(BaccaratLogic.should_banker_draw(3, 8) == false, "Banker stands on 3 vs P3=8")
	_assert(BaccaratLogic.should_banker_draw(3, 7) == true, "Banker draws on 3 vs P3=7")
	_assert(BaccaratLogic.should_banker_draw(4, 2) == true and BaccaratLogic.should_banker_draw(4, 7) == true, "Banker draws on 4 vs P3=2..7")
	_assert(BaccaratLogic.should_banker_draw(4, 1) == false and BaccaratLogic.should_banker_draw(4, 8) == false, "Banker stands on 4 vs P3=1,8")
	_assert(BaccaratLogic.should_banker_draw(5, 4) == true and BaccaratLogic.should_banker_draw(5, 3) == false, "Banker 5 rule")
	_assert(BaccaratLogic.should_banker_draw(6, 6) == true and BaccaratLogic.should_banker_draw(6, 7) == true and BaccaratLogic.should_banker_draw(6, 5) == false, "Banker 6 rule")
	_assert(BaccaratLogic.should_banker_draw(7, 6) == false, "Banker always stands on 7")

	# Natural 9 stands immediately (4 cards total) + Player 2x payout
	var nat_stream := [
		{"rank": "9", "suit": "♠"}, {"rank": "4", "suit": "♥"},
		{"rank": "K", "suit": "♦"}, {"rank": "2", "suit": "♣"},
		{"rank": "5", "suit": "♠"}, {"rank": "5", "suit": "♥"},
	]
	var nat_res := BaccaratLogic.resolve_from_cards(nat_stream, 1000, "player")
	_assert(bool(nat_res["is_natural"]) and (nat_res["deal_order"] as Array).size() == 4, "Natural 9 must stand with 4 cards")
	_assert(str(nat_res["winner"]) == "player" and int(nat_res["payout"]) == 2000, "Player win should pay 2x")

	# Banker 1.95x payout
	var bwin_stream := [
		{"rank": "3", "suit": "♠"}, {"rank": "8", "suit": "♥"},
		{"rank": "2", "suit": "♦"}, {"rank": "10", "suit": "♣"},
		{"rank": "5", "suit": "♠"}, {"rank": "5", "suit": "♥"},
	]
	var bwin_res := BaccaratLogic.resolve_from_cards(bwin_stream, 1000, "banker")
	_assert(str(bwin_res["winner"]) == "banker" and int(bwin_res["payout"]) == 1950, "Banker win should pay 1.95x")

	# Tie 9x payout on tie bet, 1x push on player/banker bet
	var tie_stream := [
		{"rank": "8", "suit": "♠"}, {"rank": "4", "suit": "♥"},
		{"rank": "Q", "suit": "♦"}, {"rank": "4", "suit": "♣"},
		{"rank": "2", "suit": "♠"}, {"rank": "2", "suit": "♥"},
	]
	var tie_res := BaccaratLogic.resolve_from_cards(tie_stream, 1000, "tie")
	_assert(str(tie_res["winner"]) == "tie" and int(tie_res["payout"]) == 9000, "Tie win should pay 9x")
	var push_res := BaccaratLogic.resolve_from_cards(tie_stream, 1000, "banker")
	_assert(bool(push_res["push"]) and int(push_res["payout"]) == 1000, "Banker bet on Tie should push 1x")

	# Determinism + 200 seeded rounds
	var r1 := BaccaratLogic.resolve(5000, "banker", SeededRNG.new("bac-det"))
	var r2 := BaccaratLogic.resolve(5000, "banker", SeededRNG.new("bac-det"))
	_assert(str(r1) == str(r2), "Baccarat determinism failed")

	var rng := SeededRNG.new("audit-baccarat-200")
	var spots := ["player", "banker", "tie"]
	for i in range(200):
		var out := BaccaratLogic.resolve(2500, spots[i % 3], rng)
		var p_tot := BaccaratLogic.hand_total(out["player_cards"])
		var b_tot := BaccaratLogic.hand_total(out["banker_cards"])
		_assert(p_tot == int(out["player_total"]) and b_tot == int(out["banker_total"]), "Baccarat total mismatch")
		_assert((out["deal_order"] as Array).size() == (out["player_cards"] as Array).size() + (out["banker_cards"] as Array).size(), "Baccarat deal_order length mismatch")
	print("[OK] BaccaratLogic verified (Punto Banco 3rd-card tableau + 200 rounds)")

func _test_floor_themes() -> void:
	for fl in range(1, 5):
		var t := FloorThemes.get_theme(fl)
		_assert(int(t["floor"]) == fl, "FloorThemes floor id mismatch")
		_assert(int(t["min_bet"]) > 0 and int(t["max_bet"]) > int(t["min_bet"]), "FloorThemes bet range invalid")
		for k in ["bg_color", "carpet_base", "carpet_pattern", "carpet_trim", "wall_color", "pillar_color", "trim_color", "fog_color", "chandelier_primary"]:
			_assert(t.has(k) and typeof(t[k]) == TYPE_COLOR, "FloorThemes missing Color key %s on floor %d" % [k, fl])

	# Day to floor mapping
	for d in range(1, 14):
		var fl := FloorThemes.day_to_floor(d)
		var expected := 1 if d <= 3 else (2 if d <= 6 else (3 if d <= 9 else 4))
		_assert(fl == expected, "day_to_floor(%d) got=%d exp=%d" % [d, fl, expected])
	_assert(FloorThemes.is_penthouse_ending_day(13, false) == true, "Day 13 non-endless must be penthouse ending")
	_assert(FloorThemes.is_penthouse_ending_day(13, true) == false, "Day 13 endless must not trigger ending")

	# Floor 3 always contains all 4 Floor 3 games + 2 extras = 6 unique games
	var f3_a := FloorThemes.select_floor_games(3, "D7-SEED", 6)
	var f3_b := FloorThemes.select_floor_games(3, "D7-SEED", 6)
	_assert(f3_a == f3_b, "Floor 3 seeded selection must be deterministic")
	_assert(f3_a.size() == 6, "Floor 3 selection size must be 6")
	for g in FloorThemes.FLOOR3_GAMES:
		_assert(f3_a.has(g), "Floor 3 must include " + g)

	# Floor 4 draws 6 unique games across all 16 deterministically
	var f4_a := FloorThemes.select_floor_games(4, "D10-APEX", 6)
	var f4_b := FloorThemes.select_floor_games(4, "D10-APEX", 6)
	_assert(f4_a == f4_b and f4_a.size() == 6, "Floor 4 seeded mix must be deterministic size 6")
	var uniq: Dictionary = {}
	for g in f4_a:
		_assert(FloorThemes.ALL_16_GAMES.has(g) and not uniq.has(g), "Floor 4 duplicate or invalid game: " + g)
		uniq[g] = true
	print("[OK] FloorThemes verified (Floors 1-4 palettes, day mapping, seeded F3/F4 pools)")

func _test_controllers_and_models() -> void:
	var specs := [
		["dragon_tower", "res://assets/models/dragon_tower.glb", DragonTowerController.new()],
		["poker_1p", "res://assets/models/poker_1p.glb", Poker1PController.new()],
		["mine_sweeper", "res://assets/models/mine_sweeper.glb", MineSweeperController.new()],
		["baccarat", "res://assets/models/baccarat.glb", BaccaratController.new()],
	]
	for spec in specs:
		var gid: String = spec[0]
		var glb_path: String = spec[1]
		var ctrl: Node = spec[2]
		_assert(FileAccess.file_exists(glb_path), "Missing GLB model: " + glb_path)

		# Verify full 11-method controller contract
		for mname in [
			"setup", "get_default_choice", "needs_choice", "has_valid_choice",
			"get_bet_button_key", "apply_choice_visual", "on_round_start",
			"on_round_step", "on_round_end", "tick", "refresh_language"
		]:
			_assert(ctrl.has_method(mname), "%s controller missing method %s" % [gid, mname])

		var dummy_machine := Node3D.new()
		var model_root: Node3D = null
		if ResourceLoader.exists(glb_path):
			var sc := load(glb_path) as PackedScene
			if sc != null:
				model_root = sc.instantiate() as Node3D
		if model_root == null:
			model_root = Node3D.new()
		dummy_machine.add_child(model_root)
		dummy_machine.add_child(ctrl)

		ctrl.call("setup", dummy_machine, model_root, gid + "_1", 3)
		var def_choice: Variant = ctrl.call("get_default_choice")
		var needs_c: bool = bool(ctrl.call("needs_choice"))
		if not needs_c:
			_assert(bool(ctrl.call("has_valid_choice", def_choice)), "%s default choice should be valid" % gid)
		var btn_key: String = str(ctrl.call("get_bet_button_key"))
		_assert(not btn_key.is_empty(), "%s bet button key empty" % gid)
		ctrl.call("apply_choice_visual", def_choice)
		ctrl.call("on_round_start", {})
		ctrl.call("on_round_step", {})
		ctrl.call("tick", 0.016, true, 2.0)
		ctrl.call("on_round_end", {})
		ctrl.call("refresh_language")
		dummy_machine.free()
	print("[OK] All 4 Floor 3 GLBs & Controllers verified against full 11-method contract")

func _test_strings_csv() -> void:
	var base_dict := _load_csv("res://lang/strings.csv")
	var frag_path := ProjectSettings.globalize_path("res://").path_join("../docs/strings_f3_f4.csv")
	var frag_dict := _load_csv(frag_path)
	_assert(frag_dict.size() >= 45, "docs/strings_f3_f4.csv should contain all F3/F4 keys, got %d" % frag_dict.size())

	var en_word_re := RegEx.new()
	en_word_re.compile("[A-Za-z]{2,}")
	for k in frag_dict.keys():
		var row: Dictionary = frag_dict[k]
		var en := str(row["en"])
		var zh := str(row["zh_CN"])
		_assert(not en.is_empty() and not zh.is_empty(), "Empty translation in strings_f3_f4.csv for " + k)
		var m := en_word_re.search(zh)
		_assert(m == null, "zh_CN for '%s' contains ASCII word '%s': %s" % [k, m.get_string() if m else "", zh])

	# Verify every tr("...") in our 4 controllers exists in base_dict or frag_dict
	var tr_re := RegEx.new()
	tr_re.compile("tr\\(\"([a-z0-9_.]+)\"\\)")
	for fname in [
		"res://machines/controllers/dragon_tower_controller.gd",
		"res://machines/controllers/poker_1p_controller.gd",
		"res://machines/controllers/mine_sweeper_controller.gd",
		"res://machines/controllers/baccarat_controller.gd",
	]:
		var f := FileAccess.open(fname, FileAccess.READ)
		_assert(f != null, "Cannot read controller: " + fname)
		if f == null:
			continue
		var txt := f.get_as_text()
		f.close()
		for m in tr_re.search_all(txt):
			var key := m.get_string(1)
			_assert(base_dict.has(key) or frag_dict.has(key), "Missing translation key '%s' used in %s" % [key, fname])
	print("[OK] docs/strings_f3_f4.csv (%d keys) purity & controller key coverage verified" % frag_dict.size())

func _load_csv(path: String) -> Dictionary:
	var out: Dictionary = {}
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		_assert(false, "Failed to open CSV: " + path)
		return out
	var header := f.get_csv_line()
	_assert(header.size() >= 3 and header[0] == "key" and header[1] == "en" and header[2] == "zh_CN", "Invalid CSV header in " + path)
	while not f.eof_reached():
		var row := f.get_csv_line()
		if row.size() < 3 or row[0].strip_edges().is_empty():
			continue
		out[row[0].strip_edges()] = {"en": row[1].strip_edges(), "zh_CN": row[2].strip_edges()}
	f.close()
	return out
