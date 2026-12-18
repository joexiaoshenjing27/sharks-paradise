extends Node

var _debug_callback = null

func _ready() -> void:
	if OS.has_feature("web"):
		_setup_web_bridge()

func _setup_web_bridge() -> void:
	_debug_callback = JavaScriptBridge.create_callback(_on_js_debug)
	var win := JavaScriptBridge.get_interface("window")
	if win != null:
		win.spDebug = _debug_callback
	_push_stats()

func _process(_delta: float) -> void:
	if OS.has_feature("web"):
		_push_stats()

func _push_stats() -> void:
	var fps := Engine.get_frames_per_second()
	var dc := int(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
	var prims := int(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
	var js := "window.spStats = { fps: %d, drawCalls: %d, primitives: %d, phase: %s, day: %d, bank: %d, tickets: %d, timer: %.1f, checksum: %s, roomCode: %s, role: %s, playerCount: %d, machineCount: %d };" % [
		fps, dc, prims,
		JSON.stringify(GameState.phase),
		GameState.day,
		GameState.bank,
		GameState.tickets,
		GameState.timer_remaining,
		JSON.stringify(GameState.get_checksum()),
		JSON.stringify(GameState.room_code),
		JSON.stringify(GameState.network_role),
		maxi(1, GameState.players.size()),
		GameState.machines.size(),
	]
	JavaScriptBridge.eval(js)

func _parse_arg(payload: String) -> Variant:
	if payload.begins_with("{") or payload.begins_with("[") or payload.begins_with("\""):
		return JSON.parse_string(payload)
	return payload

func _on_js_debug(args: Array) -> void:
	var out_json := _dispatch_debug(args)
	JavaScriptBridge.eval("window.__spDebugResult = " + out_json + ";")

func _dispatch_debug(args: Array) -> String:
	if args.is_empty():
		return JSON.stringify({"ok": false, "error": "missing command"})
	var cmd := str(args[0])
	var raw := str(args[1]) if args.size() > 1 else "{}"
	var parsed = _parse_arg(raw)
	var d: Dictionary = parsed if typeof(parsed) == TYPE_DICTIONARY else {}

	match cmd:
		"start_solo":
			var pname := str(d.get("name", "Player")) if not d.is_empty() else (str(parsed) if not raw.is_empty() and raw != "{}" else "Player")
			GameState.network_role = "solo"
			GameState.start_new_run(pname)
			get_tree().change_scene_to_file("res://scenes/lobby.tscn")
			return JSON.stringify({"ok": true})
		"host":
			var pname := str(d.get("name", "Host"))
			Net.host_room(pname)
			return JSON.stringify({"ok": true, "roomCode": GameState.room_code})
		"join":
			Net.join_room(str(d.get("code", "")), str(d.get("name", "Guest")))
			return JSON.stringify({"ok": true})
		"goto":
			var target := str(d.get("phase", parsed))
			return _cmd_goto(target)
		"cam":
			var cur := get_tree().current_scene
			if cur != null and cur.has_method("set_camera_view"):
				cur.call("set_camera_view", str(parsed))
				return JSON.stringify({"ok": true})
			return JSON.stringify({"ok": false, "error": "no set_camera_view"})
		"answer_phone":
			Net.request_lobby_action("answer_phone")
			return JSON.stringify({"ok": true})
		"ready":
			var zone := str(d.get("zone", "lobby_limo" if GameState.phase == "lobby" else "elevator_exit"))
			Net.request_travel_ready(zone)
			return JSON.stringify({"ok": true, "zone": zone})
		"board_limo":
			var zone := str(d.get("zone", "lobby_limo" if GameState.phase == "lobby" else "entrance_limo"))
			Net.request_limo_seat(zone, bool(d.get("seated", true)))
			return JSON.stringify({"ok": true, "zone": zone})
		"select_floor":
			Net.request_select_floor(int(d.get("floor", 1)))
			return JSON.stringify({"ok": true, "floor": GameState.floor_num})
		"early_exit":
			Net.request_lobby_action("early_exit")
			return JSON.stringify({"ok": true})
		"expire_timer":
			if GameState.is_authority() and GameState.phase == "casino":
				GameState.timer_remaining = 0.01
				GameState.tick_timer(0.1)
				return JSON.stringify({"ok": true, "phase": GameState.phase, "entranceMode": GameState.entrance_mode})
			return JSON.stringify({"ok": false})
		"pit_fall":
			Net.request_pit_fallen()
			return JSON.stringify({"ok": true})
		"set_bet":
			Net.request_set_bet(str(d.get("id", "")), int(d.get("amount", 50)))
			return JSON.stringify({"ok": true})
		"type_draft":
			var mid := str(d.get("id", ""))
			var cur := get_tree().current_scene
			if cur != null and cur.get("machines_by_id") != null and cur.machines_by_id.has(mid):
				var m: CasinoMachine = cur.machines_by_id[mid]
				if m.keypad != null:
					m.keypad.type_draft_digit(str(d.get("digits", "")))
					return JSON.stringify({"ok": true})
			return JSON.stringify({"ok": false, "error": "machine not found"})
		"press_bet":
			Net.request_press_bet(str(d.get("id", "")))
			return JSON.stringify({"ok": true})
		"choose":
			Net.request_set_choice(str(d.get("id", "")), d.get("choice", null))
			return JSON.stringify({"ok": true})
		"action":
			var act_arg: Variant = d.get("payload", d) if d.has("action") else str(d.get("action", ""))
			Net.request_round_action(str(d.get("id", "")), act_arg)
			return JSON.stringify({"ok": true})
		"goto_floor":
			var fl := int(d.get("floor", int(str(parsed)) if str(parsed).is_valid_int() else 1))
			if GameState.is_authority():
				GameState.jump_to_floor(fl)
				get_tree().change_scene_to_file("res://scenes/casino_floor.tscn")
				return JSON.stringify({"ok": true, "floor": GameState.floor_num, "day": GameState.day})
			return JSON.stringify({"ok": false, "error": "not authority"})
		"goto_day13":
			if GameState.is_authority():
				GameState.jump_to_day13()
				get_tree().change_scene_to_file("res://scenes/day13_penthouse.tscn")
				return JSON.stringify({"ok": true, "phase": "day13"})
			return JSON.stringify({"ok": false, "error": "not authority"})
		"grant_item":
			var iid := str(d.get("id", str(parsed)))
			if GameState.item_manager != null:
				var e := GameState.item_manager.grant_item(iid)
				return JSON.stringify({"ok": not e.is_empty(), "entry": e})
			return JSON.stringify({"ok": false})
		"use_item":
			var iid := str(d.get("id", ""))
			var res := Net.request_use_item(iid, d)
			return JSON.stringify(res)
		"shred":
			var act := str(d.get("action", "sell"))
			var part := str(d.get("part", "eye"))
			var res := Net.request_shredder_action(act, part)
			return JSON.stringify(res)
		"set_bank":
			if GameState.is_authority():
				GameState.bank = maxi(0, int(d.get("amount", int(str(parsed)) if str(parsed).is_valid_int() else 1000)))
				GameState.state_changed.emit()
				return JSON.stringify({"ok": true, "bank": GameState.bank})
			return JSON.stringify({"ok": false})
		"end_day":
			if GameState.is_authority():
				var s := GameState.settle_day("timer")
				if GameState.network_role == "host":
					Net.cl_phase.rpc(GameState.phase, GameState.to_snapshot())
				return JSON.stringify({"ok": true, "summary": s})
			return JSON.stringify({"ok": false, "error": "not authority"})
		"next_day":
			Net.request_lobby_action("next_day")
			return JSON.stringify({"ok": true})
		"set_locale":
			I18n.set_locale(str(parsed))
			return JSON.stringify({"ok": true, "locale": I18n.current_locale})
		"focus_keypad":
			var cur := get_tree().current_scene
			if cur == null:
				return JSON.stringify({"ok": false, "error": "no scene"})
			var want_game := str(d.get("game", "blackjack"))
			var target_m: CasinoMachine = null
			var all_m: Dictionary = cur.get("machines_by_id") if cur.get("machines_by_id") != null else {}
			for m in all_m.values():
				if m is CasinoMachine:
					if target_m == null or (m as CasinoMachine).game_type == want_game:
						target_m = m as CasinoMachine
						if target_m.game_type == want_game:
							break
			var pl := cur.get("player") as PlayerController
			if target_m == null or pl == null or target_m.keypad == null:
				return JSON.stringify({"ok": false, "error": "machine or player missing"})
			var kp_head := target_m.keypad.find_child("Head", true, false) as Node3D
			var kp_pos := kp_head.global_position if kp_head != null else target_m.keypad.global_position + Vector3(0, 1.02, 0)
			var bb_pos := kp_pos
			if target_m.bet_button != null:
				var bb_head := target_m.bet_button.find_child("Head", true, false) as Node3D
				bb_pos = bb_head.global_position if bb_head != null else target_m.bet_button.global_position + Vector3(0, 0.95, 0)
			var mid := kp_pos.lerp(bb_pos, 0.42)
			var aim_key := str(d.get("key", ""))
			if not aim_key.is_empty():
				var kn := target_m.keypad.find_child(aim_key, true, false) as Node3D
				if kn != null:
					mid = kn.global_position
			var fwd := (target_m.keypad.global_transform.basis.z).normalized()
			var dist := float(d.get("dist", 0.92))
			var cam_world := mid + fwd * dist + Vector3(0.0, 0.42, 0.0)
			pl.global_position = Vector3(cam_world.x, 0.0, cam_world.z)
			pl.velocity = Vector3.ZERO
			var eye_pos := pl.global_position + Vector3(0.0, PlayerController.STAND_EYE_Y, 0.0)
			var to_mid := mid - eye_pos
			var horiz := Vector2(to_mid.x, to_mid.z).length()
			pl.rotation.y = atan2(-to_mid.x, -to_mid.z)
			var pitch := atan2(to_mid.y, maxf(0.01, horiz))
			pl._pitch = clampf(pitch, -1.42, 1.42)
			if pl._head != null:
				pl._head.rotation.x = pl._pitch
			var lbl_count := 0
			for c in target_m.keypad.find_children("*", "Label3D", true, false):
				lbl_count += 1
			var bb_text := ""
			if target_m.bet_button != null:
				for c in target_m.bet_button.find_children("*", "Label3D", true, false):
					bb_text = (c as Label3D).text
			return JSON.stringify({"ok": true, "machine_id": target_m.machine_id, "game_type": target_m.game_type, "keypad_labels": lbl_count, "bet_button_text": bb_text})
		"player_pose":
			var cur := get_tree().current_scene
			var pl := cur.get("player") as PlayerController if cur != null else null
			if pl == null:
				return JSON.stringify({"ok": false, "error": "no player"})
			if d.has("pos"):
				var pa: Array = d["pos"]
				var np := Vector3(float(pa[0]), float(pa[1]), float(pa[2]))
				if bool(d.get("raw", false)):
					pl.global_position = np
				else:
					pl.teleport_to(np)
			if d.has("yaw"):
				pl.rotation.y = float(d["yaw"])
			if d.has("pitch"):
				pl._pitch = clampf(float(d["pitch"]), -1.42, 1.42)
				if pl._head != null:
					pl._head.rotation.x = pl._pitch
			var gp := pl.global_position
			var sp := pl._safe_spawn_pos
			var hov_lbl := ""
			if pl._hovered_node != null and pl._hovered_node.has_method("get_interact_label"):
				hov_lbl = str(pl._hovered_node.call("get_interact_label"))
			var hud_n := cur.get("hud") as GameHUD
			var hov_vis := hud_n._hover_box.visible if (hud_n != null and hud_n._hover_box != null) else false
			return JSON.stringify({"ok": true, "pos": [gp.x, gp.y, gp.z], "safe_spawn": [sp.x, sp.y, sp.z], "hovered": hov_lbl, "hover_visible": hov_vis})
		"open_modal":
			var hud := get_tree().current_scene.find_child("GameHUD", true, false) if get_tree().current_scene else null
			if hud != null and hud.has_method("open_modal"):
				hud.call("open_modal", str(parsed))
				return JSON.stringify({"ok": true})
			return JSON.stringify({"ok": false})
		"save_slot":
			var sid := str(d.get("slot", "1")) if not d.is_empty() else str(parsed)
			var ok_sv := GameState.save_to_slot(sid)
			return JSON.stringify({"ok": ok_sv, "slot": sid})
		"load_slot":
			var sid := str(d.get("slot", "1")) if not d.is_empty() else str(parsed)
			var lres := GameState.load_from_slot(sid)
			if bool(lres.get("ok", false)):
				get_tree().change_scene_to_file(GameState.get_scene_path_for_phase(str(lres.get("phase", "lobby"))))
			return JSON.stringify(lres)
		"list_saves":
			return JSON.stringify({"ok": true, "slots": SaveManager.list_slots()})
		"set_player_name":
			var nm := str(d.get("name", "")) if not d.is_empty() else str(parsed)
			var final_nm := GameState.set_player_name_from_input(nm)
			return JSON.stringify({"ok": true, "name": final_nm, "custom": GameState.has_custom_player_name})
		"grant_item":
			var iid := str(d.get("id", "taser")) if not d.is_empty() else str(parsed)
			var entry := GameState.item_manager.grant_item(iid) if GameState.item_manager != null else {}
			return JSON.stringify({"ok": not entry.is_empty(), "entry": entry})
		"test_shop_ball":
			var cur := get_tree().current_scene
			if cur == null or cur.get("props_ctrl") == null or cur.get("player") == null:
				return JSON.stringify({"ok": false, "error": "not in lobby"})
			var pl := cur.get("player") as PlayerController
			var props := cur.get("props_ctrl") as LobbyPropsController
			GameState.tickets = 50
			var trailer: Node3D = props._trailer_root
			var cur3d := cur as Node3D
			var space: PhysicsDirectSpaceState3D = cur3d.get_world_3d().direct_space_state
			var ray_ok := true
			var ray_detail := {}
			var slot0_vis: Node3D = props._slot_item_visuals.get(0, null)
			var slot0_proxy: InteractProxy = null
			if slot0_vis != null:
				for c in slot0_vis.get_children():
					if c is InteractProxy:
						slot0_proxy = c as InteractProxy
						break
			var buy_node := trailer.find_child("BuyButton", true, false) as Node3D if trailer != null else null
			var buy_proxy: InteractProxy = null
			if buy_node != null:
				for c in buy_node.get_children():
					if c is InteractProxy:
						buy_proxy = c as InteractProxy
						break
			for pair in [["slot0", slot0_proxy], ["checkout", props._checkout_proxy], ["buy", buy_proxy]]:
				var pr: InteractProxy = pair[1]
				if pr == null:
					ray_ok = false
					ray_detail[pair[0]] = "missing"
					continue
				var ppos := pr.global_position
				var cam_from := ppos + trailer.global_transform.basis.z.normalized() * 1.5 + Vector3(0.0, 0.35, 0.0)
				var q := PhysicsRayQueryParameters3D.create(cam_from, ppos, 1 | InteractProxy.INTERACT_COLLISION_LAYER)
				q.collide_with_areas = true
				q.collide_with_bodies = true
				var hit: Dictionary = space.intersect_ray(q)
				var ok_hit: bool = (not hit.is_empty()) and (hit["collider"] is InteractProxy)
				ray_detail[pair[0]] = "OK" if ok_hit else str(hit.get("collider", null))
				if not ok_hit:
					ray_ok = false
			var cost0 := int(props.shop_stock[0]["ticket_cost"])
			slot0_proxy.interact(pl)
			var picked_shop := pl.held_item_type.begins_with("shop_item:") and props.held_shop_slot == 0
			pl.global_position = props._checkout_anchor.global_position + trailer.global_transform.basis.z.normalized() * 1.8
			cur.call("on_player_q_shop_item", pl, null)
			var in_box_q := bool(props.shop_stock[0]["in_box"]) and props.held_shop_slot == -1 and pl.held_item_type == ""
			buy_proxy.interact(pl)
			var bought_ok := bool(props.shop_stock[0]["purchased"]) and GameState.tickets == (50 - cost0) and GameState.purchased_for_elevator.size() >= 1
			# Basketball pickup + short Q vs full Q charge throw
			var ball := props._tracked_ball
			var ball_proxy: InteractProxy = null
			if ball != null:
				for c in ball.get_children():
					if c is InteractProxy:
						ball_proxy = c as InteractProxy
						break
			ball_proxy.interact(pl)
			var picked_ball := (pl.held_item_type == "basketball")
			pl._throw_basketball(0.05)
			var speed_short := (props._tracked_ball as RigidBody3D).linear_velocity.length() if props._tracked_ball is RigidBody3D else 0.0
			var b2 := props._tracked_ball
			var b2_proxy: InteractProxy = null
			if b2 != null:
				for c in b2.get_children():
					if c is InteractProxy:
						b2_proxy = c as InteractProxy
						break
			b2_proxy.interact(pl)
			pl._throw_basketball(1.0)
			var speed_full := (props._tracked_ball as RigidBody3D).linear_velocity.length() if props._tracked_ball is RigidBody3D else 0.0
			return JSON.stringify({
				"ok": ray_ok and picked_shop and in_box_q and bought_ok and picked_ball and (speed_full > speed_short * 2.0),
				"rayOk": ray_ok, "rayDetail": ray_detail,
				"pickedShop": picked_shop, "inBoxQ": in_box_q, "boughtOk": bought_ok,
				"pickedBall": picked_ball, "speedShort": speed_short, "speedFull": speed_full,
			})
		"state":
			var cur_scene := get_tree().current_scene
			var pl_node := cur_scene.get("player") as PlayerController if cur_scene != null else null
			var eye_h := pl_node._head.position.y if (pl_node != null and pl_node._head != null) else 0.0
			var limo_n := cur_scene.get("_limo") as LimoVehicle if cur_scene != null else null
			return JSON.stringify({
				"role": GameState.network_role,
				"phase": GameState.phase,
				"entranceMode": GameState.entrance_mode,
				"elevatorMode": GameState.elevator_mode,
				"playerName": GameState.local_player_name,
				"hasCustomName": GameState.has_custom_player_name,
				"day": GameState.day,
				"floor": GameState.floor_num,
				"daySeed": GameState.day_seed,
				"bank": GameState.bank,
				"quota": GameState.quota,
				"minBet": GameState.get_effective_min_bet(),
				"maxBet": GameState.get_effective_max_bet(""),
				"tickets": GameState.tickets,
				"timer": GameState.timer_remaining,
				"phoneAnswered": GameState.phone_answered,
				"limoDoorOpen": limo_n.door_open if limo_n != null else false,
				"eyeY": eye_h,
				"localColor": GameState.local_color_hex,
				"players": GameState.players,
				"challenge": GameState.challenge,
				"roomCode": GameState.room_code,
				"checksum": GameState.get_checksum(),
				"machines": GameState.machines,
				"inventory": GameState.item_manager.inventory if GameState.item_manager != null else [],
				"bodyParts": GameState.body_effects.to_dict() if GameState.body_effects != null else {},
				"playerStats": GameState.player_stats,
				"lastSummary": GameState.last_summary,
				"playerCount": maxi(1, GameState.players.size()),
			})
	return JSON.stringify({"ok": false, "error": "unknown command: " + cmd})

func _cmd_goto(target: String) -> String:
	var scene_map := {
		"main_menu": "res://scenes/main_menu.tscn",
		"style_preview": "res://scenes/style_preview.tscn",
		"lobby": "res://scenes/lobby.tscn",
		"casino_entrance": "res://scenes/casino_entrance.tscn",
		"elevator": "res://scenes/elevator.tscn",
		"casino": "res://scenes/casino_floor.tscn",
		"burial_pit": "res://scenes/burial_pit.tscn",
		"day13": "res://scenes/day13_penthouse.tscn",
	}
	if not scene_map.has(target):
		return JSON.stringify({"ok": false, "error": "unknown scene: " + target})
	GameState.phase = target
	get_tree().change_scene_to_file(scene_map[target])
	return JSON.stringify({"ok": true, "phase": target})
