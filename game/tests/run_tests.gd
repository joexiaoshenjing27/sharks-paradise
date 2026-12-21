extends SceneTree

var failures: Array[String] = []

func _assert(cond: bool, msg: String) -> void:
	if not cond:
		failures.append(msg)
		printerr("[FAIL] " + msg)

func _initialize() -> void:
	print("=== Shark's Paradise Godot 4 Test Suite ===")
	_test_fixtures()
	_test_f2_and_f3_logic()
	_test_items_shredder_day13()
	_test_game_state()
	_test_all_players_elevator_exit()
	_test_floor_layout()
	_test_i18n_and_csv()

	if failures.is_empty():
		print("ALL TESTS PASSED")
		quit(0)
	else:
		printerr("TESTS FAILED: %d failure(s)" % failures.size())
		quit(1)

func _test_fixtures() -> void:
	var f := FileAccess.open("res://tests/fixtures/rng_and_games.json", FileAccess.READ)
	_assert(f != null, "Fixture file res://tests/fixtures/rng_and_games.json must exist")
	if f == null:
		return
	var data: Dictionary = JSON.parse_string(f.get_as_text())
	f.close()
	_assert(typeof(data) == TYPE_DICTIONARY, "Fixture JSON must parse as Dictionary")

	# 1. RNG exact bit-for-bit match
	var r1 := SeededRNG.new("D1-FIXTURE")
	var seq: Array = data["rng"]["seq"]
	for i in range(seq.size()):
		var got := r1.next()
		var exp_val := float(seq[i])
		_assert(absf(got - exp_val) < 1e-12, "RNG seq[%d] mismatch: got=%s exp=%s" % [i, str(got), str(exp_val)])
	var rfork := r1.fork("child")
	var fseq: Array = data["rng"]["forkSeq"]
	for i in range(fseq.size()):
		var got := rfork.int_range(0, 999)
		_assert(got == int(fseq[i]), "RNG fork[%d] mismatch: got=%d exp=%d" % [i, got, int(fseq[i])])
	var shuf := r1.shuffle([0, 1, 2, 3, 4, 5, 6, 7])
	var exp_shuf: Array = data["rng"]["shuffle"]
	for i in range(exp_shuf.size()):
		_assert(int(shuf[i]) == int(exp_shuf[i]), "RNG shuffle[%d] mismatch" % i)

	# 2. Roulette 200 rounds
	var r_rng := SeededRNG.new("fix-roulette-200")
	for row in data["roulette"]:
		var out := RouletteLogic.resolve_spin({str(row["spot"]): int(row["wager"])}, r_rng)
		_assert(int(out["pocket_index"]) == int(row["pocketIndex"]) and int(out["payout"]) == int(row["payout"]),
			"Roulette mismatch: got=%s exp=%s" % [str(out), str(row)])

	# 3. Wheel of Fortune 200 rounds
	var w_rng := SeededRNG.new("fix-wof-200")
	for row in data["wheel_of_fortune"]:
		var out := WheelOfFortuneLogic.resolve_spin(int(row["wager"]), w_rng)
		_assert(int(out["segment_index"]) == int(row["segmentIndex"]) and int(out["payout"]) == int(row["payout"]),
			"WoF mismatch: got=%s exp=%s" % [str(out), str(row)])

	# 4. Duck Race 200 rounds
	var d_rng := SeededRNG.new("fix-duck-200")
	for row in data["duck_race"]:
		var out := DuckRaceLogic.resolve_race(int(row["wager"]), int(row["pick"]), d_rng)
		_assert(int(out["winner_index"]) == int(row["winnerIndex"]) and int(out["payout"]) == int(row["payout"]),
			"DuckRace mismatch: got=%s exp=%s" % [str(out), str(row)])

	# 5. Blackjack 200 rounds
	var bj_rng := SeededRNG.new("fix-bj-200")
	var shoe: Array = BlackjackLogic.create_shuffled_shoe(bj_rng, 6)
	for row in data["blackjack"]:
		var p: Array = []
		var d: Array = []
		for _k in range(2):
			if shoe.size() < 20:
				shoe = BlackjackLogic.create_shuffled_shoe(bj_rng, 6)
			p.append(shoe.pop_back())
		for _k in range(2):
			if shoe.size() < 20:
				shoe = BlackjackLogic.create_shuffled_shoe(bj_rng, 6)
			d.append(shoe.pop_back())
		while int(BlackjackLogic.evaluate_hand(p)["total"]) < 16:
			if shoe.size() < 20:
				shoe = BlackjackLogic.create_shuffled_shoe(bj_rng, 6)
			p.append(shoe.pop_back())
		var pe := BlackjackLogic.evaluate_hand(p)
		if not pe["is_bust"] and not pe["is_blackjack"]:
			while int(BlackjackLogic.evaluate_hand(d)["total"]) < 17:
				if shoe.size() < 20:
					shoe = BlackjackLogic.create_shuffled_shoe(bj_rng, 6)
				d.append(shoe.pop_back())
		var out := BlackjackLogic.settle_outcome(p, d, int(row["wager"]))
		_assert(int(out["player_total"]) == int(row["playerTotal"])
			and int(out["dealer_total"]) == int(row["dealerTotal"])
			and str(out["result"]) == str(row["result"])
			and int(out["payout"]) == int(row["payout"]),
			"Blackjack mismatch: got=%s exp=%s" % [str(out), str(row)])

	# 6. Slots 200 rounds
	var s_rng := SeededRNG.new("fix-slots-200")
	for row in data["slots"]:
		var out := SlotsLogic.resolve_spin(int(row["wager"]), s_rng)
		var stops: Array = out["stops"]
		var exp_stops: Array = row["stops"]
		_assert(int(stops[0]) == int(exp_stops[0]) and int(stops[1]) == int(exp_stops[1])
			and int(stops[2]) == int(exp_stops[2]) and int(out["payout"]) == int(row["payout"]),
			"Slots mismatch: got=%s exp=%s" % [str(out), str(row)])

	# 7. Street Craps 200 rounds
	var c_rng := SeededRNG.new("fix-craps-200")
	for row in data["street_craps"]:
		var pt: Variant = null
		var res: Dictionary = {}
		var rolls: int = 0
		while rolls < 40:
			res = StreetCrapsLogic.resolve_roll(str(row["betType"]), int(row["wager"]), pt, c_rng)
			pt = res["next_point"]
			rolls += 1
			if str(res["status"]) != "POINT":
				break
		_assert(rolls == int(row["rolls"]) and str(res["status"]) == str(row["status"])
			and int(res["payout"]) == int(row["payout"]),
			"Craps mismatch: got=%s exp=%s" % [str(res), str(row)])

	print("[OK] RNG + 6 Floor 1 games (1200 rounds) matched JS fixtures 100%")

func _test_f2_and_f3_logic() -> void:
	# Verify all 6 Floor 2 games + 4 Floor 3 games + 16 modular controllers compile & resolve deterministically
	var rng := SeededRNG.new("wave3-f2f3-check")

	# Hi-Lo 50:50 = 1.94x
	var odds50 := HiLoLogic.get_odds(50)
	_assert(absf(float(odds50["low_mult"]) - 1.94) < 0.01 and absf(float(odds50["high_mult"]) - 1.94) < 0.01, "HiLo 50:50 must be 1.94x")
	var hl := HiLoLogic.resolve(100, {"dial": 50, "side": "high"}, rng)
	_assert(hl.has("roll") and hl.has("payout"), "HiLo resolve returns roll and payout")

	# Keno, Plinko, Money Wheel, Baccarat
	var kn := KenoLogic.resolve(100, [1, 5, 10, 15, 20], rng)
	_assert((kn["drawn"] as Array).size() == 5, "Keno draws 5 balls")
	var pl := PlinkoLogic.resolve(100, "MED", rng)
	_assert(int(pl["bin_index"]) >= 0 and int(pl["bin_index"]) <= 8, "Plinko bin in 0..8")
	var mw := MoneyWheelLogic.resolve(100, "green", rng)
	_assert(mw.has("segment_index") and mw.has("payout"), "MoneyWheel resolve returns segment_index")
	var bc := BaccaratLogic.resolve(100, "banker", rng)
	_assert(str(bc["winner"]) in ["player", "banker", "tie"], "Baccarat resolves valid winner")

	# Multi-step: Penguin Cross, Crash, Dragon Tower, 1P Poker, Mine Sweeper, Street Craps
	var pc := PenguinCrossLogic.start_round(100, null, rng)
	var pc_step := PenguinCrossLogic.step_round(pc["state"], "hop", {}, rng)
	_assert(pc_step.has("finished") and pc_step.has("step_data"), "PenguinCross hop works")

	var cr := CrashLogic.start_round(100, null, rng)
	var cr_step := CrashLogic.step_round(cr["state"], "eject", {"elapsed": 0.5, "live_mult": 1.15}, rng)
	_assert(bool(cr_step["finished"]) == true, "Crash eject finishes round")

	var dt := DragonTowerLogic.start_round(100, "medium", rng)
	var dt_step := DragonTowerLogic.step_round(dt["state"], "pick", {"col": 0}, rng)
	_assert(dt_step.has("step_data"), "DragonTower pick works")

	var pk := Poker1PLogic.start_round(100, null, rng)
	var pk_step := Poker1PLogic.step_round(pk["state"], "draw", {}, rng)
	_assert(bool(pk_step["finished"]) == true and pk_step["outcome"].has("payout"), "Poker1P draw settles")

	var ms := MineSweeperLogic.start_round(100, 5, rng)
	var ms_step := MineSweeperLogic.step_round(ms["state"], "pick", {"tile": 0}, rng)
	_assert(ms_step.has("step_data"), "MineSweeper pick works")

	# All 16 controller scripts & model GLBs exist
	for g in FloorThemes.ALL_16_GAMES:
		var mpath := "res://assets/models/%s.glb" % g
		var cpath := "res://machines/controllers/%s_controller.gd" % g
		_assert(ResourceLoader.exists(mpath), "Missing GLB for " + g)
		_assert(ResourceLoader.exists(cpath), "Missing controller for " + g)
	print("[OK] All 16 games (F1+F2+F3+F4) logic, GLBs, and controllers verified")

func _test_items_shredder_day13() -> void:
	_assert(ItemRegistry.get_all_items().size() == 15, "ItemRegistry must define 15 items")
	var gs := root.get_node_or_null("GameState")
	if gs != null:
		gs.ensure_subsystems()
	_assert(gs != null and gs.item_manager != null and gs.body_effects != null, "GameState must host ItemManager & BodyPartEffects")
	if gs != null:
		gs.network_role = "solo"
		gs.start_new_run("Tester")
		# Shredder sell & buyback
		var sell_r: Dictionary = gs.body_effects.sell_part("eye", gs.tickets)
		_assert(bool(sell_r["ok"]) and int(sell_r["ticket_delta"]) == 3 and gs.body_effects.is_eye_blackout_active(), "Shredder sell eye")
		var buy_r: Dictionary = gs.body_effects.buyback_part("eye", 10)
		_assert(bool(buy_r["ok"]) and not gs.body_effects.is_eye_blackout_active(), "Shredder buyback eye")
		# Day 13 ending math
		var pay := Day13Penthouse.resolve_debt_payoff(14500000)
		_assert(bool(pay["ok"]) and str(pay["ending_id"]) == "debt_paid" and int(pay["final_bank"]) == 500000, "Day 13 debt payoff")
		var flip := Day13Penthouse.resolve_coin_flip(14000000, SeededRNG.new("day13-flip"))
		_assert(str(flip["ending_id"]) in ["double_win", "double_lose"], "Day 13 coin flip")
	print("[OK] 15 Items, Body Shredder, and Day 13 Penthouse verified")

func _test_game_state() -> void:
	var gs := root.get_node_or_null("GameState")
	_assert(gs != null, "GameState autoload must exist")
	if gs == null:
		return
	gs.network_role = "solo"
	gs.start_new_run("Alice")
	_assert(gs.phase == "lobby" and gs.bank == 1000 and gs.tickets == 6, "start_new_run initial state")
	gs.enter_elevator()
	_assert(gs.phase == "elevator", "enter_elevator sets phase")
	gs.enter_casino()
	_assert(gs.phase == "casino" and gs.timer_running, "enter_casino sets phase and timer")
	_assert(not gs.is_quota_met(), "Day 1 initial bank < quota so is_quota_met() is false")
	gs.timer_remaining = 187.5
	gs.enter_elevator_mode("switch")
	_assert(gs.phase == "elevator" and gs.elevator_mode == "switch", "unmet quota enters elevator in switch mode")
	gs.select_floor(2)
	gs.enter_casino(true)
	_assert(gs.phase == "casino" and gs.floor_num == 2 and absf(gs.timer_remaining - 187.5) < 0.01, "floor switch resumes casino without resetting timer")
	gs.select_floor(1)
	gs.enter_casino(false)

	# Checksum stability + snapshot round-trip
	var c1: String = gs.get_checksum()
	var snap: Dictionary = gs.to_snapshot()
	gs.local_player_name = "LocalOnlyName"
	gs.network_role = "guest"
	_assert(not gs.is_authority(), "guest is_authority must be false")
	var bank_before: int = gs.bank
	gs.add_balance(500, "illegal_guest_edit")
	_assert(gs.bank == bank_before, "guest add_balance must be blocked")
	gs.apply_snapshot(snap)
	_assert(gs.local_player_name == "LocalOnlyName", "apply_snapshot must never overwrite local fields")
	_assert(gs.get_checksum() == c1, "checksum must match after snapshot round-trip")

	# Settlement + next day
	gs.network_role = "solo"
	gs.add_balance(600, "win", "1")
	gs.record_player_bet("1", "Alice", 200)
	gs.record_player_payout("1", "Alice", 800)
	var summary: Dictionary = gs.settle_day("timer")
	_assert(bool(summary["met"]) == true and int(summary["bank_delta"]) == 600, "settle_day met quota")
	gs.advance_next_day()
	_assert(gs.day == 2 and gs.phase == "lobby", "advance_next_day increments day")
	_assert(gs.quota > gs.bank and gs.quota == gs._compute_quota_for_day(2, gs.bank), "next day quota scales dynamically from previous day balance")
	var q_low: int = gs._compute_quota_for_day(2, 1600)
	var q_high: int = gs._compute_quota_for_day(2, 5000)
	_assert(q_high > q_low * 2, "higher previous day balance yields proportionally higher next-day quota")
	var lim_low: Dictionary = gs.compute_bet_limits_for_quota(1250, 1)
	var lim_high: Dictionary = gs.compute_bet_limits_for_quota(25000, 1)
	_assert(int(lim_low["min_bet"]) == 50 and int(lim_low["max_bet"]) == 1000, "Day 1 quota=1250 yields clean 50..1000 limits")
	_assert(int(lim_high["min_bet"]) > int(lim_low["min_bet"]) * 10 and int(lim_high["max_bet"]) > int(lim_low["max_bet"]) * 10, "bet min/max scale dynamically with daily quota")
	var distinct_mins := {}
	var lowest_min := 2147483647
	for mid in gs.machines.keys():
		var m_min: int = gs.get_effective_min_bet(str(mid))
		distinct_mins[m_min] = true
		lowest_min = mini(lowest_min, m_min)
		_assert(int(gs.machines[mid]["saved_bet"]) == m_min, "new day resets saved_bet to machine's own min_bet")
		_assert(gs.machines[mid]["choice"] == null, "new day clears choice")
	_assert(distinct_mins.size() >= 2, "machines on a floor must have varied minimum bets")
	_assert(lowest_min <= 10, "floor must include ultra-low penny/low-stakes machines (<= $10 on early days), got %d" % lowest_min)
	print("[OK] GameState authority, snapshot, checksum, settlement verified")

func _test_all_players_elevator_exit() -> void:
	var gs := root.get_node_or_null("GameState")
	var net := root.get_node_or_null("Net")
	_assert(gs != null and net != null, "GameState and Net autoloads must exist")
	if gs == null or net == null:
		return

	# 1. Active round blocks casino_exit even in solo
	gs.network_role = "solo"
	gs.start_new_run("Alice")
	gs.players = {1: {"id": 1, "name": "Alice", "phase": "casino"}}
	gs.enter_casino(false)
	net._active_rounds["roulette_1"] = {"game": "roulette"}
	net._auth_ready(1, "casino_exit")
	_assert(gs.phase == "casino", "casino_exit must be blocked while active rounds exist")
	net._active_rounds.clear()

	# 2. Solo casino_exit enters elevator immediately in switch mode (quota unmet)
	net._auth_ready(1, "casino_exit")
	_assert(gs.phase == "elevator" and gs.elevator_mode == "switch", "solo casino_exit enters elevator in switch mode when quota unmet")

	# 3. Multiplayer (3 players) casino_exit requires ALL 3 players (even >50% does not start countdown)
	gs.players = {
		1: {"id": 1, "name": "Host", "phase": "casino"},
		2: {"id": 2, "name": "P2", "phase": "casino"},
		3: {"id": 3, "name": "P3", "phase": "casino"},
	}
	gs.bank = gs.quota + 500
	gs.enter_casino(false)
	net._auth_ready(1, "casino_exit")
	_assert(gs.phase == "casino" and net._ready_peers.size() == 1 and net._ready_countdown < 0.0, "1/3 at casino_exit waits without countdown")
	net._auth_ready(2, "casino_exit")
	_assert(gs.phase == "casino" and net._ready_peers.size() == 2 and net._ready_countdown < 0.0, "2/3 (>50%) at casino_exit still waits for all players without countdown")
	# Guest 3 disconnects -> remaining 2/2 are all ready -> transitions immediately to elevator (down mode)
	net._remove_guest(3)
	_assert(gs.phase == "elevator" and gs.elevator_mode == "down", "disconnecting unready guest resolves casino_exit to elevator down mode")

	# 4. Multiplayer (3 players) elevator_to_entrance also requires ALL players
	gs.players = {
		1: {"id": 1, "name": "Host", "phase": "elevator"},
		2: {"id": 2, "name": "P2", "phase": "elevator"},
		3: {"id": 3, "name": "P3", "phase": "elevator"},
	}
	gs.enter_elevator_mode("down")
	net._auth_ready(1, "elevator_to_entrance")
	net._auth_ready(2, "elevator_to_entrance")
	_assert(gs.phase == "elevator" and net._ready_peers.size() == 2 and net._ready_countdown < 0.0, "2/3 (>50%) at elevator_to_entrance waits for all players without countdown")
	net._auth_ready(3, "elevator_to_entrance")
	_assert(gs.phase == "casino_entrance" and gs.entrance_mode == "return_early", "3/3 at elevator_to_entrance transitions to casino_entrance")

	# Clean up
	gs.players = {1: {"id": 1, "name": "Alice", "phase": "lobby"}}
	gs.start_new_run("Alice")
	print("[OK] All-players casino_exit & elevator_to_entrance gates verified")

func _test_floor_layout() -> void:
	for fl in range(1, 5):
		for n in range(1, 7):
			var layout := FloorLayout.generate("D1-LAY", n, fl)
			var machines: Array = layout["machines"]
			var min_total := maxi(12, 2 * n + 4)
			_assert(machines.size() >= min_total, "F%d N=%d total machines=%d < %d" % [fl, n, machines.size(), min_total])
			var per_game: Dictionary = {}
			for m in machines:
				var g: String = str(m["game"])
				per_game[g] = int(per_game.get(g, 0)) + 1
			var min_copies := maxi(2, int(ceil(float(n) / 2.0)))
			for g in per_game.keys():
				_assert(int(per_game[g]) >= min_copies, "F%d N=%d game=%s copies=%d < %d" % [fl, n, g, int(per_game[g]), min_copies])
	print("[OK] FloorLayout scaling verified for Floors 1-4 & N=1..6")

func _test_i18n_and_csv() -> void:
	var f := FileAccess.open("res://lang/strings.csv", FileAccess.READ)
	_assert(f != null, "res://lang/strings.csv must exist")
	if f == null:
		return
	var header := f.get_csv_line()
	_assert(header.size() >= 3 and header[0] == "key" and header[1] == "en" and header[2] == "zh_CN", "CSV header must be key,en,zh_CN")
	var dict: Dictionary = {}
	var en_word_re := RegEx.new()
	en_word_re.compile("[A-Za-z]{2,}")
	while not f.eof_reached():
		var row := f.get_csv_line()
		if row.size() < 3 or row[0].strip_edges().is_empty():
			continue
		var k := row[0].strip_edges()
		var en := row[1].strip_edges()
		var zh := row[2].strip_edges()
		_assert(not en.is_empty(), "Empty en value for key: " + k)
		_assert(not zh.is_empty(), "Empty zh_CN value for key: " + k)
		var m := en_word_re.search(zh)
		_assert(m == null, "zh_CN for '%s' contains English word '%s': %s" % [k, m.get_string() if m else "", zh])
		dict[k] = {"en": en, "zh_CN": zh}
	f.close()

	# Scan all .gd and .tscn files for tr("...") keys
	var tr_re := RegEx.new()
	tr_re.compile("tr\\(\"([a-z0-9_.]+)\"\\)")
	var scanned := _collect_files("res://", [".gd", ".tscn"])
	for p in scanned:
		if p.begins_with("res://tests/"):
			continue
		var rf := FileAccess.open(p, FileAccess.READ)
		if rf == null:
			continue
		var txt := rf.get_as_text()
		rf.close()
		for match_obj in tr_re.search_all(txt):
			var key := match_obj.get_string(1)
			_assert(dict.has(key), "Missing translation key '%s' referenced in %s" % [key, p])
	print("[OK] i18n CSV (%d keys) completeness & zh_CN purity verified" % dict.size())

func _collect_files(dir_path: String, exts: Array) -> Array[String]:
	var out: Array[String] = []
	var d := DirAccess.open(dir_path)
	if d == null:
		return out
	d.list_dir_begin()
	var name := d.get_next()
	while not name.is_empty():
		if not name.begins_with("."):
			var full := dir_path.path_join(name)
			if d.current_is_dir():
				out.append_array(_collect_files(full, exts))
			else:
				for ext in exts:
					if name.ends_with(ext):
						out.append(full)
						break
		name = d.get_next()
	d.list_dir_end()
	return out
