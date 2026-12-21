extends SceneTree

var failures: Array[String] = []

func _assert(cond: bool, msg: String) -> void:
	if not cond:
		failures.append(msg)
		printerr("[FAIL] " + msg)

func _initialize() -> void:
	print("=== Shark's Paradise Items, Lobby, Punishment & Day 13 Test Suite ===")
	_test_registry_and_glbs()
	_test_all_15_items()
	_test_body_shredder_and_handicaps()
	_test_lobby_shop_and_sketchy_flow()
	_test_day13_endings()
	_test_punishment_overlay()
	_test_strings_csv_purity()

	if failures.is_empty():
		print("ALL ITEMS & FLOWS TESTS PASSED")
		quit(0)
	else:
		printerr("TESTS FAILED: %d failure(s)" % failures.size())
		quit(1)

func _test_registry_and_glbs() -> void:
	var all_items := ItemRegistry.get_all_items()
	_assert(all_items.size() == 15, "ItemRegistry must define 15 items, got %d" % all_items.size())
	_assert(ItemRegistry.get_active_ids().size() == 11, "Must have 11 active items")
	_assert(ItemRegistry.get_passive_ids().size() == 4, "Must have 4 passive items")

	for it in all_items:
		var path: String = str(it["model_path"])
		_assert(FileAccess.file_exists(path), "Missing item GLB: " + path)
		_assert(int(it["ticket_cost"]) > 0, "Invalid ticket_cost for " + str(it["id"]))

	for extra in [
		"res://assets/models/item_trailer.glb",
		"res://assets/models/body_shredder.glb",
		"res://assets/models/sketchy_guy.glb",
		"res://assets/models/test_buddy.glb",
		"res://assets/models/hoop.glb",
		"res://assets/models/basketball.glb",
		"res://assets/models/bat.glb",
		"res://assets/models/shark_fountain.glb",
		"res://assets/models/phone_booth.glb",
		"res://assets/models/cardboard_box.glb",
		"res://assets/models/hot_tub.glb",
		"res://assets/models/checkers_table.glb",
		"res://assets/models/debt_atm.glb",
		"res://assets/models/giant_coin.glb",
		"res://assets/models/penthouse_throne.glb",
	]:
		_assert(FileAccess.file_exists(extra), "Missing prop/day13 GLB: " + extra)
	print("[OK] ItemRegistry (15 items) + all 30 exported GLB assets verified on disk")

func _test_all_15_items() -> void:
	var body := BodyPartEffects.new()
	var mgr := ItemManager.new()
	mgr.configure("TEST-SEED-ITEMS", body, null)

	# 1. Stake Holder power scaling (+20%/stack)
	_assert(absf(mgr.get_power_multiplier() - 1.0) < 0.001, "Base power must be 1.0")
	mgr.grant_item("stake_holder")
	_assert(absf(mgr.get_power_multiplier() - 1.2) < 0.001, "1x Stake Holder power must be 1.2")
	mgr.grant_item("stake_holder")
	_assert(absf(mgr.get_power_multiplier() - 1.4) < 0.001, "2x Stake Holder power must be 1.4")

	# Reset to 1x Stake Holder (power = 1.2) for deterministic scaling checks
	mgr.consume_first_of("stake_holder")
	_assert(absf(mgr.get_power_multiplier() - 1.2) < 0.001, "Power after consuming 1 Stake Holder = 1.2")

	# 2. Taser (5x * power max bet)
	mgr.grant_item("taser")
	var t_res := mgr.use_item("taser", {"in_casino": true, "machine_id": "roulette_0"})
	_assert(bool(t_res["ok"]) and mgr.get_effective_max_bet("roulette_0", 1000) == 6000,
		"Taser with 1.2x power must boost 1000 -> 6000, got %d" % mgr.get_effective_max_bet("roulette_0", 1000))

	# 3. Golden Chip (free bet / loss protection — avoided loss must NOT set last_loss)
	mgr.last_loss = 0
	mgr.grant_item("golden_chip")
	var gc_res := mgr.use_item("golden_chip", {"in_casino": true, "machine_id": "slots_0"})
	_assert(bool(gc_res["ok"]) and mgr.is_golden_chip_armed_for("slots_0"), "Golden Chip armed on slots_0")
	var mod_gc := mgr.apply_bet_modifiers(500, 0, false, Vector3.ZERO, "slots_0")
	_assert(int(mod_gc["final_payout"]) == 500 and not mgr.golden_chip_armed and mgr.last_loss == 0 and bool(mod_gc["loss_avoided"]),
		"Golden Chip must refund 500 loss, disarm, and not record last_loss")
	# Free bet with actual_deduct=0: final_payout=0, avoided_amount=500, last_loss still 0
	mgr.grant_item("golden_chip")
	mgr.use_item("golden_chip", {"in_casino": true, "machine_id": "slots_0"})
	var mod_gc_free := mgr.apply_bet_modifiers(500, 0, false, Vector3.ZERO, "slots_0", 0)
	_assert(int(mod_gc_free["final_payout"]) == 0 and mgr.last_loss == 0 and bool(mod_gc_free["loss_avoided"]) and int(mod_gc_free["avoided_amount"]) == 500,
		"Golden Chip free bet loss (actual_deduct=0) must keep last_loss=0 and mark loss_avoided")

	# 4. Holy Statue (aura radius & charges block loss inside radius)
	mgr.grant_item("holy_statue")
	var hs_res := mgr.use_item("holy_statue", {"in_casino": true, "player_pos": Vector3(10, 0, 10)})
	_assert(bool(hs_res["ok"]) and int(hs_res["charges"]) == 4, "Holy Statue charges with 1.2x power = round(3.6)=4")
	var mod_hs_in := mgr.apply_bet_modifiers(400, 0, false, Vector3(11, 0, 10), "roulette_0")
	_assert(int(mod_hs_in["final_payout"]) == 400 and mgr.last_loss == 0 and bool(mod_hs_in["loss_avoided"]),
		"Holy Statue blocks loss inside radius without setting last_loss")
	var mod_hs_out := mgr.apply_bet_modifiers(400, 0, false, Vector3(50, 0, 50), "roulette_0")
	_assert(int(mod_hs_out["final_payout"]) == 0 and mgr.last_loss == 400 and not bool(mod_hs_out["loss_avoided"]),
		"Outside Holy Statue radius takes full loss")

	# 5. Insurance (25% * stacks * power, capped at 75% — last_loss only counts un-avoided portion)
	mgr.grant_item("insurance")
	var mod_ins := mgr.apply_bet_modifiers(1000, 0, false, Vector3(50, 0, 50), "roulette_0")
	# 1 stack * 0.25 * 1.2 = 0.30 -> saves 300, net loss = 700
	_assert(int(mod_ins["final_payout"]) == 300 and mgr.last_loss == 700 and int(mod_ins["avoided_amount"]) == 300,
		"1x Insurance @ 1.2x power saves 300/1000 and records last_loss=700, got payout=%d last_loss=%d" % [int(mod_ins["final_payout"]), mgr.last_loss])
	mgr.grant_item("insurance")
	mgr.grant_item("insurance")
	mgr.grant_item("insurance")
	var mod_ins_cap := mgr.apply_bet_modifiers(1000, 0, false, Vector3(50, 0, 50), "roulette_0")
	_assert(int(mod_ins_cap["final_payout"]) == 750, "Insurance must cap at 75% (750/1000)")

	# 6. Angel's Reel (uses last_loss > 0)
	mgr.last_loss = 500
	mgr.grant_item("angels_reel")
	var ar_res := mgr.use_item("angels_reel", {})
	_assert(bool(ar_res["ok"]) and bool(ar_res["consumed"]), "Angel's Reel executes and consumes")

	# 7. Gambler's Confidence + Drink + Microphone + Bonus Draw on win
	mgr.grant_item("gamblers_confidence") # +0.50 * 1.2 = +0.60
	mgr.grant_item("drink")
	var dr_res := mgr.use_item("drink", {})
	_assert(bool(dr_res["ok"]) and absf(float(dr_res["duration_sec"]) - 36.0) < 0.01, "Drink duration 30 * 1.2 = 36s")
	mgr.tick(0.5, false)
	_assert(absf(mgr.get_drunk_roll()) > 0.001, "Drink must produce non-zero wobble roll")

	mgr.grant_item("microphone")
	var mic_res := mgr.use_item("microphone", {})
	_assert(bool(mic_res["ok"]) and mgr.mic_timer > 0.0, "Microphone activates when mouth owned")
	mgr.set_mic_hum_boost(true)

	# Profit = 100; extra_mult = 1.0 + 0.60 (conf) + 1.20 (drink) + 0.72 (mic @ 1.0 * 1.2) = 3.52 -> profit 352 -> final 452
	var mod_win := mgr.apply_bet_modifiers(100, 200, true, Vector3.ZERO, "roulette_0")
	_assert(int(mod_win["final_payout"]) == 452, "Win modifiers (Conf+Drink+Mic @ 1.2x) expected 452, got %d" % int(mod_win["final_payout"]))

	# 8. Camera (within 20s of win)
	mgr.grant_item("camera")
	var cam_res := mgr.use_item("camera", {})
	# last_win = 352; 352 * 0.35 * 1.2 = 147.84 -> 148
	_assert(bool(cam_res["ok"]) and int(cam_res["bank_delta"]) == 148,
		"Camera bonus expected 148, got %d" % int(cam_res.get("bank_delta", -1)))

	# 9. Devil's Reel (requires last_win > 0)
	mgr.last_win = 300
	mgr.grant_item("devils_reel")
	var dv_res := mgr.use_item("devils_reel", {})
	_assert(bool(dv_res["ok"]) and bool(dv_res["consumed"]), "Devil's Reel executes and consumes")

	# 10. Bonus Draw passive ticket drop (test with high stack count -> guaranteed drop)
	for _i in range(8):
		mgr.grant_item("bonus_draw")
	var dropped: int = 0
	for _k in range(10):
		var m := mgr.apply_bet_modifiers(100, 200, true, Vector3.ZERO, "slots_0")
		dropped += int(m["ticket_drops"])
	_assert(dropped > 0, "Bonus Draw must drop at least 1 ticket over 10 wins")

	# 11. Mystery Box (opens into 1 of other 14 items)
	mgr.grant_item("mystery_box")
	var mb_res := mgr.use_item("mystery_box", {})
	_assert(bool(mb_res["ok"]) and str(mb_res["prize_id"]) != "mystery_box" and ItemRegistry.has_item(str(mb_res["prize_id"])),
		"Mystery Box must grant valid non-mystery_box item")

	# 12. Time Machine (60s rolling ring buffer)
	mgr.snapshots.clear()
	mgr.clock_sec = 0.0
	mgr.record_snapshot({"bank": 2000, "timer_remaining": 290.0})
	mgr.clock_sec = 30.0
	mgr.record_snapshot({"bank": 1500, "timer_remaining": 260.0})
	mgr.clock_sec = 70.0
	mgr.record_snapshot({"bank": 400, "timer_remaining": 220.0})
	# Cutoff is 70 - 60 = 10 -> snapshot at t=0 is dropped since snapshots[1].t (30) >= 10, oldest is t=0 or t=30
	mgr.grant_item("time_machine")
	var tm_res := mgr.use_item("time_machine", {})
	_assert(bool(tm_res["ok"]) and int(tm_res["rewound_bank"]) >= 1500,
		"Time Machine must rewind bank to earlier snapshot, got %d" % int(tm_res.get("rewound_bank", -1)))

	# 13. Quota Gun (sacrifices 1 body part -> eye, pays 33% * power of quota)
	mgr.grant_item("quota_gun")
	var qg_res := mgr.use_item("quota_gun", {"quota": 10000})
	# 10000 * 0.33 * 1.2 = 3960
	_assert(bool(qg_res["ok"]) and str(qg_res["sacrificed_part"]) == "eye" and int(qg_res["bank_delta"]) == 3960,
		"Quota Gun expected eye + 3960, got %s" % str(qg_res))
	_assert(not body.has_part("eye"), "Quota Gun must remove eye from BodyPartEffects")

	body.free()
	mgr.free()
	print("[OK] All 15 items, Stake Holder scaling, Time Machine rewind & bet modifiers verified")

func _test_body_shredder_and_handicaps() -> void:
	var bp := BodyPartEffects.new()
	var tix: int = 2

	# Sell Eye (+3 -> 5)
	var r1 := bp.sell_part("eye", tix)
	_assert(bool(r1["ok"]) and int(r1["new_tickets"]) == 5 and bp.is_eye_blackout_active(), "Sell eye grants +3 tix & activates blackout")
	tix = int(r1["new_tickets"])

	# Sell Mouth (+3 -> 8)
	var r2 := bp.sell_part("mouth", tix)
	_assert(bool(r2["ok"]) and int(r2["new_tickets"]) == 8 and bp.is_muted() and not bp.can_use_microphone(), "Sell mouth grants +3 tix & mutes")
	tix = int(r2["new_tickets"])

	# Sell Body (+5 -> 13)
	var r3 := bp.sell_part("body", tix)
	_assert(bool(r3["ok"]) and int(r3["new_tickets"]) == 13 and bp.is_rolling_mode(), "Sell body grants +5 tix & enables roll mode")
	_assert(absf(bp.get_eye_height() - BodyPartEffects.ROLL_EYE_HEIGHT) < 0.001, "Missing body drops eye height to 0.45m")
	_assert(absf(bp.get_move_speed() - BodyPartEffects.ROLL_SPEED) < 0.001, "Missing body switches speed to 4.5 m/s")
	_assert(not bp.can_jump(), "Missing body disables jumping")
	tix = int(r3["new_tickets"])

	# Buyback Body (-6 -> 7)
	var b1 := bp.buyback_part("body", tix)
	_assert(bool(b1["ok"]) and int(b1["new_tickets"]) == 7 and not bp.is_rolling_mode() and bp.can_jump(), "Buyback body costs 6 tix & restores walking")
	tix = int(b1["new_tickets"])

	# Buyback Eye (-4 -> 3)
	var b2 := bp.buyback_part("eye", tix)
	_assert(bool(b2["ok"]) and int(b2["new_tickets"]) == 3 and not bp.is_eye_blackout_active(), "Buyback eye costs 4 tix & clears blackout")
	tix = int(b2["new_tickets"])

	# Buyback Mouth (-4 fails with only 3 tickets)
	var b3 := bp.buyback_part("mouth", tix)
	_assert(not bool(b3["ok"]) and str(b3["error_key"]) == "shredder.err_no_tickets", "Insufficient tickets blocks buyback")

	bp.free()
	print("[OK] Body Shredder sell/buyback math & Eye/Mouth/Body handicaps verified")

func _test_lobby_shop_and_sketchy_flow() -> void:
	var ctrl := LobbyPropsController.new()
	var mgr := ItemManager.new()
	var stock := ctrl.roll_shop_stock("D1-SHOP-TEST")
	_assert(stock.size() == 4, "Item Trailer must stock 4 items")

	# Pickup slot 0 -> drop into checkout box -> buy
	var pk := ctrl.pickup_shelf_item(0)
	_assert(bool(pk["ok"]) and ctrl.held_shop_slot == 0, "Pickup shelf slot 0")
	var dr := ctrl.drop_held_item_into_checkout()
	_assert(bool(dr["ok"]) and ctrl.held_shop_slot == -1, "Drop into checkout box")
	var cost := ctrl.get_checkout_total_cost()
	_assert(cost > 0, "Checkout total cost > 0")

	var buy := ctrl.buy_checkout_items(cost + 5)
	_assert(bool(buy["ok"]) and int(buy["new_tickets"]) == 5 and ctrl.purchased_for_elevator.size() == 1,
		"Buy deducts exact tickets and queues item for Elevator Sketchy Guy")

	# Reroll shop (-2 tickets)
	var rr := ctrl.reroll_shop(5, "D1-SHOP-TEST")
	_assert(bool(rr["ok"]) and int(rr["new_tickets"]) == 3 and ctrl.shop_stock.size() == 4, "Reroll costs 2 tickets and rolls 4 items")

	# Elevator Sketchy Guy delivery
	var deliv := ctrl.collect_sketchy_items(mgr)
	_assert(bool(deliv["ok"]) and (deliv["delivered"] as Array).size() == 1 and mgr.inventory.size() == 1,
		"Sketchy Guy delivers purchased items into ItemManager inventory")
	var deliv2 := ctrl.collect_sketchy_items(mgr)
	_assert(not bool(deliv2["ok"]) and bool(deliv2["already_collected"]), "Second Sketchy Guy collect is idempotent")

	# Test Buddy whack cooldown
	_assert(ctrl.whack_test_buddy(Vector3(0, 0, -1), 12.0), "First bat whack succeeds")
	_assert(not ctrl.whack_test_buddy(Vector3(0, 0, -1), 12.0), "Immediate second whack blocked by 0.45s cooldown")

	mgr.free()
	ctrl.free()
	print("[OK] Physical Item Trailer, Checkout, Reroll, Sketchy Guy & Test Buddy verified")

func _test_day13_endings() -> void:
	# Ending 1: Debt Paid ($14M ATM)
	_assert(not Day13Penthouse.can_pay_debt(13999999), "Below $14M cannot pay debt")
	_assert(Day13Penthouse.can_pay_debt(14000000), "Exactly $14M can pay debt")
	var fail_pay := Day13Penthouse.resolve_debt_payoff(10000000)
	_assert(not bool(fail_pay["ok"]) and int(fail_pay["shortfall"]) == 4000000, "Shortfall reported cleanly")
	var ok_pay := Day13Penthouse.resolve_debt_payoff(15500000)
	_assert(bool(ok_pay["ok"]) and str(ok_pay["ending_id"]) == "debt_paid" and int(ok_pay["final_bank"]) == 1500000,
		"Debt Paid ending leaves excess balance")

	# Ending 2 & 3: Double-or-Nothing 50/50 Giant Coin Flip
	var seen_win := false
	var seen_lose := false
	for i in range(40):
		var r := Day13Penthouse.resolve_coin_flip(14000000, SeededRNG.new("coin-seed-%d" % i))
		if str(r["ending_id"]) == "double_win":
			_assert(bool(r["heads"]) and int(r["final_bank"]) == 28000000, "Heads doubles bank")
			seen_win = true
		elif str(r["ending_id"]) == "double_lose":
			_assert(not bool(r["heads"]) and int(r["final_bank"]) == 0, "Tails zeroes bank")
			seen_lose = true
		if seen_win and seen_lose:
			break
	_assert(seen_win and seen_lose, "50/50 Coin Flip must produce both double_win and double_lose endings")
	print("[OK] Day 13 Apex Penthouse all 3 endings verified")

func _test_punishment_overlay() -> void:
	var po := PunishmentOverlay.new()
	po.show_punishment({
		"day": 4,
		"quota": 4100,
		"end_bank": 1200,
		"player_stats": {
			"1": {"name": "Alice", "run_bets": 12, "run_net": -800},
		},
	})
	_assert(po.visible, "PunishmentOverlay becomes visible on show_punishment")
	_assert(int(po.get_last_summary()["day"]) == 4, "PunishmentOverlay stores summary")
	po.hide_punishment()
	_assert(not po.visible, "PunishmentOverlay hides cleanly")
	po.free()
	print("[OK] PunishmentOverlay lifecycle verified")

func _test_strings_csv_purity() -> void:
	var csv_path := "res://../docs/strings_items_lobby.csv"
	var f := FileAccess.open(csv_path, FileAccess.READ)
	_assert(f != null, "docs/strings_items_lobby.csv must exist")
	if f == null:
		return
	var header := f.get_csv_line()
	_assert(header.size() >= 3 and header[0] == "key" and header[1] == "en" and header[2] == "zh_CN", "CSV header must be key,en,zh_CN")
	var keys: Dictionary = {}
	var en_word_re := RegEx.new()
	en_word_re.compile("[A-Za-z]{2,}")
	while not f.eof_reached():
		var row := f.get_csv_line()
		if row.size() < 3 or row[0].strip_edges().is_empty():
			continue
		var k := row[0].strip_edges()
		var en := row[1].strip_edges()
		var zh := row[2].strip_edges()
		_assert(not en.is_empty(), "Empty en for key: " + k)
		_assert(not zh.is_empty(), "Empty zh_CN for key: " + k)
		var m := en_word_re.search(zh)
		_assert(m == null, "zh_CN for '%s' contains ASCII word '%s': %s" % [k, m.get_string() if m else "", zh])
		keys[k] = true
	f.close()

	# Verify all 15 item name/desc keys exist in fragment
	for it in ItemRegistry.get_all_items():
		_assert(keys.has(str(it["name_key"])), "Missing name_key in CSV: " + str(it["name_key"]))
		_assert(keys.has(str(it["desc_key"])), "Missing desc_key in CSV: " + str(it["desc_key"]))

	# Verify all tr("...") keys used in our owned scripts exist in either base strings.csv or our fragment
	var base_keys: Dictionary = {}
	var bf := FileAccess.open("res://lang/strings.csv", FileAccess.READ)
	if bf != null:
		bf.get_csv_line()
		while not bf.eof_reached():
			var r := bf.get_csv_line()
			if r.size() >= 3 and not r[0].strip_edges().is_empty():
				base_keys[r[0].strip_edges()] = true
		bf.close()

	var tr_re := RegEx.new()
	tr_re.compile("tr\\(\"([a-z0-9_.]+)\"\\)")
	for script_path in [
		"res://systems/item_registry.gd",
		"res://systems/item_manager.gd",
		"res://systems/body_part_effects.gd",
		"res://systems/lobby_props_controller.gd",
		"res://scenes/day13_penthouse.gd",
		"res://ui/punishment_overlay.gd",
	]:
		var rf := FileAccess.open(script_path, FileAccess.READ)
		_assert(rf != null, "Owned script must exist: " + script_path)
		if rf == null:
			continue
		var txt := rf.get_as_text()
		rf.close()
		for m in tr_re.search_all(txt):
			var k := m.get_string(1)
			_assert(keys.has(k) or base_keys.has(k), "Missing key '%s' referenced in %s" % [k, script_path])

	print("[OK] docs/strings_items_lobby.csv (%d keys) completeness & strict zh_CN purity verified" % keys.size())
