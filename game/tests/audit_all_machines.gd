extends SceneTree

# Comprehensive runtime audit for ALL 16 casino machines across Floors 1-4:
# 1. Physics raycast occlusion check (mask=5, exact match to Player InteractRay) for EVERY InteractProxy
# 2. Full playable round simulation (keypad -> choice -> bet_button -> multi-step actions -> settle -> IDLE)

var _failures: Array[String] = []
var _warnings: Array[String] = []
var _checked_games: Dictionary = {}

func _initialize() -> void:
	call_deferred("_run_audit")

func _run_audit() -> void:
	await process_frame
	await process_frame

	var gs := root.get_node_or_null("GameState")
	var net := root.get_node_or_null("Net")
	var cfg := root.get_node_or_null("Config")
	if gs == null or net == null or cfg == null:
		print("[FAIL] Autoloads missing (GameState/Net/Config)")
		quit(1)
		return

	# Check all 16 games by testing Floors 1, 2, 3 (and 4)
	for fl in [1, 2, 3]:
		await _audit_floor(fl, gs, net, cfg)

	print("\n================ MACHINE PLAYABILITY AUDIT ================")
	print("Games audited: %d / 16 -> %s" % [_checked_games.size(), str(_checked_games.keys())])
	print("Warnings: %d" % _warnings.size())
	for w in _warnings:
		print("  [WARN] " + w)
	print("Failures: %d" % _failures.size())
	for f in _failures:
		print("  [FAIL] " + f)
	print("===========================================================")
	quit(0 if _failures.is_empty() else 1)

func _audit_floor(fl: int, gs: Node, net: Node, cfg: Node) -> void:
	print("\n--- Auditing Floor %d ---" % fl)
	gs.start_new_run("Tester", {})
	gs.bank = 5000000
	gs.select_floor(fl)
	gs.enter_casino()

	var casino_sc: PackedScene = load("res://scenes/casino_floor.tscn")
	var casino := casino_sc.instantiate()
	root.add_child(casino)
	# Wait 4 physics frames so StaticBody3D transforms & shapes are registered in PhysicsServer3D
	for _i in range(4):
		await physics_frame
		await process_frame

	var machines_dict: Dictionary = casino.get("machines_by_id")
	var space: PhysicsDirectSpaceState3D = (casino as Node3D).get_world_3d().direct_space_state

	# Group one representative machine per game_type on this floor
	var reps: Dictionary = {}
	for mid in machines_dict.keys():
		var m: Node3D = machines_dict[mid]
		var gt := str(m.get("game_type"))
		if not _checked_games.has(gt) and not reps.has(gt):
			reps[gt] = m

	for gt in reps.keys():
		var m: Node3D = reps[gt]
		_checked_games[gt] = fl
		await _audit_single_machine(m, gt, space, gs, net, cfg)

	casino.queue_free()
	await process_frame
	await process_frame

func _collect_proxies(node: Node, out: Array) -> void:
	if node is InteractProxy:
		out.append(node)
	for c in node.get_children():
		_collect_proxies(c, out)

func _audit_single_machine(m: Node3D, gt: String, space: PhysicsDirectSpaceState3D, gs: Node, net: Node, cfg: Node) -> void:
	var mid := str(m.get("machine_id"))
	var proxies: Array = []
	_collect_proxies(m, proxies)

	if m.get("keypad") == null:
		_failures.append("%s (%s): missing keypad" % [gt, mid])
	if m.get("bet_button") == null:
		_failures.append("%s (%s): missing bet_button" % [gt, mid])
	if proxies.is_empty():
		_failures.append("%s (%s): 0 InteractProxies found" % [gt, mid])
		return

	# 1. Physics Raycast Occlusion Check from realistic standing positions in front of the machine (+Z local)
	var player_eye_positions: Array[Vector3] = [
		m.to_global(Vector3(0.0, 1.36, 1.75)),
		m.to_global(Vector3(0.0, 1.36, 2.25)),
		m.to_global(Vector3(-0.75, 1.36, 1.95)),
		m.to_global(Vector3(0.75, 1.36, 1.95)),
		m.to_global(Vector3(0.0, 1.36, 1.35)),
	]

	var blocked_proxies: Array[String] = []
	var choice_proxies: Array = []
	var action_proxies: Array = []
	var bet_btn_proxy: InteractProxy = null
	var keypad_key_proxy: InteractProxy = null

	for p_any in proxies:
		var p: InteractProxy = p_any
		var pname := _proxy_desc(m, p)
		var pk := str(p.proxy_kind)
		if pk == "choice" or pk == "drag_slider" or str(p.get_parent().name).begins_with("Choice_"):
			choice_proxies.append(p)
		if pk == "action" or str(p.get_parent().name).begins_with("Action_") or str(p.get_parent().name).begins_with("Tile_"):
			action_proxies.append(p)
		if str(p.get_parent().name) == "Btn_Main":
			bet_btn_proxy = p
		if str(p.get_parent().name) == "Key_5":
			keypad_key_proxy = p

		# Get proxy world center (including collision shape offset)
		var cs := p.get_child(0) as CollisionShape3D if p.get_child_count() > 0 else null
		var target_pos: Vector3 = cs.global_position if cs != null else p.global_position

		var reachable := false
		var last_blocker := "none"
		for eye in player_eye_positions:
			var dist := eye.distance_to(target_pos)
			if dist > 3.15:
				continue
			var q := PhysicsRayQueryParameters3D.create(eye, target_pos, 5)
			q.collide_with_areas = true
			q.collide_with_bodies = true
			var hit := space.intersect_ray(q)
			if hit.is_empty():
				last_blocker = "no_hit"
				continue
			var col = hit["collider"]
			if col == p:
				reachable = true
				break
			else:
				var cpar := str(col.get_parent().name) if col is Node and col.get_parent() != null else "?"
				last_blocker = "%s[parent=%s] (layer=%d, dist=%.2f vs target=%.2f)" % [str(col.name), cpar, int(col.collision_layer) if col is CollisionObject3D else -1, eye.distance_to(hit["position"]), dist]
		if not reachable:
			blocked_proxies.append("%s blocked by %s" % [pname, last_blocker])

	if not blocked_proxies.is_empty():
		var sample := ", ".join(blocked_proxies.slice(0, 6))
		if blocked_proxies.size() > 6:
			sample += " (+%d more)" % (blocked_proxies.size() - 6)
		_failures.append("%s (%s): %d/%d InteractProxies UNREACHABLE by raycast! %s" % [gt, mid, blocked_proxies.size(), proxies.size(), sample])

	# 2. Playable Round Test: Keypad -> Choice -> BetButton -> Multi-step -> Settle -> IDLE
	var kp = m.get("keypad")
	var bb = m.get("bet_button")
	if keypad_key_proxy != null:
		keypad_key_proxy.interact(null)
		await process_frame

	# Pick a choice if machine has choice proxies (some games like keno/roulette/duck_race need a choice)
	if not choice_proxies.is_empty():
		if gt == "keno":
			for idx in range(mini(3, choice_proxies.size())):
				choice_proxies[idx].interact(null)
				await process_frame
		else:
			choice_proxies[0].interact(null)
			await process_frame

	var bank_before: int = gs.bank
	if bet_btn_proxy == null:
		_failures.append("%s (%s): BetButton has no Btn_Main InteractProxy" % [gt, mid])
		return

	bet_btn_proxy.interact(null)
	await process_frame
	await process_frame

	var mstate: Dictionary = gs.machines.get(mid, {})
	var rstate := str(mstate.get("round_state", "IDLE"))
	var bank_after_bet: int = gs.bank
	if rstate == "IDLE" and bank_after_bet == bank_before:
		_failures.append("%s (%s): Pressing BetButton did NOT start a round! (choice=%s, status=%s)" % [gt, mid, str(mstate.get("choice")), str(kp.get("_status_msg")) if kp != null else ""])
		return

	# If multi-step game, drive it to completion via its action proxies / request_action
	var multi_games := ["blackjack", "street_craps", "penguin_cross", "crash", "dragon_tower", "poker_1p", "mine_sweeper"]
	if gt in multi_games:
		await _drive_multistep_machine(m, gt, mid, gs, net, action_proxies)

	# Wait for round to settle back to IDLE (max 6.0s)
	var waited := 0.0
	while waited < 6.0:
		var st_now := str(gs.machines.get(mid, {}).get("round_state", "IDLE"))
		if st_now == "IDLE" and str(m.get("round_state")) == "IDLE":
			break
		await create_timer(0.1).timeout
		waited += 0.1

	var final_gs_state := str(gs.machines.get(mid, {}).get("round_state", "IDLE"))
	var final_m_state := str(m.get("round_state"))
	var bb_disabled := bool(bb.get("_disabled")) if bb != null else false
	if final_gs_state != "IDLE" or final_m_state != "IDLE" or bb_disabled:
		_failures.append("%s (%s): Round did NOT finish cleanly! gs=%s, machine=%s, betBtnDisabled=%s" % [gt, mid, final_gs_state, final_m_state, str(bb_disabled)])
	else:
		var blocked_str := "OK" if blocked_proxies.is_empty() else "BLOCKED:%d" % blocked_proxies.size()
		print("  [CHECK] %-18s proxies=%2d ray=%-10s bet=%d->%d final_bank=%d settle=%.1fs" % [gt, proxies.size(), blocked_str, bank_before, bank_after_bet, gs.bank, waited])

func _drive_multistep_machine(m: Node3D, gt: String, mid: String, gs: Node, net: Node, action_proxies: Array) -> void:
	await create_timer(0.25).timeout
	match gt:
		"blackjack":
			if not _click_proxy_by_parent(action_proxies, "Action_stand"):
				_failures.append("blackjack (%s): missing Action_stand proxy" % mid)
		"street_craps":
			for _k in range(14):
				await create_timer(0.25).timeout
				if str(gs.machines.get(mid, {}).get("round_state", "IDLE")) == "IDLE":
					break
				if not _click_proxy_by_parent(action_proxies, "Action_roll"):
					_failures.append("street_craps (%s): missing Action_roll proxy" % mid)
					break
		"penguin_cross":
			if not _click_proxy_by_parent(action_proxies, "Action_hop"):
				_failures.append("penguin_cross (%s): missing Action_hop proxy" % mid)
			await create_timer(0.25).timeout
			if str(gs.machines.get(mid, {}).get("round_state", "IDLE")) != "IDLE":
				if not _click_proxy_by_parent(action_proxies, "Action_cashout"):
					_failures.append("penguin_cross (%s): missing Action_cashout proxy" % mid)
		"crash":
			await create_timer(0.35).timeout
			if str(gs.machines.get(mid, {}).get("round_state", "IDLE")) != "IDLE":
				if not _click_proxy_by_parent(action_proxies, "Action_eject"):
					_failures.append("crash (%s): missing Action_eject proxy" % mid)
		"dragon_tower":
			var clicked_tile := false
			for p in action_proxies:
				if str(p.get_parent().name).begins_with("Tile_0_") or str(p.get_parent().name).begins_with("Tile_"):
					p.interact(null)
					clicked_tile = true
					break
			if not clicked_tile:
				_failures.append("dragon_tower (%s): missing Tile_* proxy" % mid)
			await create_timer(0.25).timeout
			if str(gs.machines.get(mid, {}).get("round_state", "IDLE")) != "IDLE":
				if not _click_proxy_by_parent(action_proxies, "Action_cashout"):
					_failures.append("dragon_tower (%s): missing Action_cashout proxy" % mid)
		"poker_1p":
			if not _click_proxy_by_parent(action_proxies, "Action_draw"):
				_failures.append("poker_1p (%s): missing Action_draw proxy" % mid)
		"mine_sweeper":
			var clicked_t := false
			for p in action_proxies:
				if str(p.get_parent().name).begins_with("Tile_"):
					p.interact(null)
					clicked_t = true
					break
			if not clicked_t:
				_failures.append("mine_sweeper (%s): missing Tile_* proxy" % mid)
			await create_timer(0.25).timeout
			if str(gs.machines.get(mid, {}).get("round_state", "IDLE")) != "IDLE":
				if not _click_proxy_by_parent(action_proxies, "Action_cashout"):
					_failures.append("mine_sweeper (%s): missing Action_cashout proxy" % mid)

func _click_proxy_by_parent(proxies: Array, parent_name: String) -> bool:
	for p in proxies:
		if str(p.get_parent().name) == parent_name:
			p.interact(null)
			return true
	return false

func _proxy_desc(m: Node3D, p: InteractProxy) -> String:
	var par := p.get_parent()
	return "%s(%s)" % [str(par.name) if par != null else "?", p.get_interact_label()]
