class_name CasinoMachine
extends Node3D

const MODEL_MAP := {
	"roulette": "res://assets/models/roulette.glb",
	"wheel_of_fortune": "res://assets/models/wheel_of_fortune.glb",
	"duck_race": "res://assets/models/duck_race.glb",
	"blackjack": "res://assets/models/blackjack.glb",
	"slots": "res://assets/models/slots.glb",
	"street_craps": "res://assets/models/street_craps.glb",
	"penguin_cross": "res://assets/models/penguin_cross.glb",
	"crash": "res://assets/models/crash.glb",
	"hilo": "res://assets/models/hilo.glb",
	"keno": "res://assets/models/keno.glb",
	"plinko": "res://assets/models/plinko.glb",
	"money_wheel": "res://assets/models/money_wheel.glb",
	"dragon_tower": "res://assets/models/dragon_tower.glb",
	"poker_1p": "res://assets/models/poker_1p.glb",
	"mine_sweeper": "res://assets/models/mine_sweeper.glb",
	"baccarat": "res://assets/models/baccarat.glb",
}

const CONTROLLER_MAP := {
	"roulette": "res://machines/controllers/roulette_controller.gd",
	"wheel_of_fortune": "res://machines/controllers/wheel_of_fortune_controller.gd",
	"duck_race": "res://machines/controllers/duck_race_controller.gd",
	"blackjack": "res://machines/controllers/blackjack_controller.gd",
	"slots": "res://machines/controllers/slots_controller.gd",
	"street_craps": "res://machines/controllers/street_craps_controller.gd",
	"penguin_cross": "res://machines/controllers/penguin_cross_controller.gd",
	"crash": "res://machines/controllers/crash_controller.gd",
	"hilo": "res://machines/controllers/hilo_controller.gd",
	"keno": "res://machines/controllers/keno_controller.gd",
	"plinko": "res://machines/controllers/plinko_controller.gd",
	"money_wheel": "res://machines/controllers/money_wheel_controller.gd",
	"dragon_tower": "res://machines/controllers/dragon_tower_controller.gd",
	"poker_1p": "res://machines/controllers/poker_1p_controller.gd",
	"mine_sweeper": "res://machines/controllers/mine_sweeper_controller.gd",
	"baccarat": "res://machines/controllers/baccarat_controller.gd",
}

const TABLE_HEIGHT_DROP := {
	"roulette": 0.0,
	"blackjack": 0.0,
	"street_craps": 0.0,
	"duck_race": 0.0,
	"penguin_cross": 0.0,
	"poker_1p": 0.0,
	"baccarat": 0.0,
	"keno": 0.0,
	"mine_sweeper": 0.0,
	"hilo": 0.0,
	"slots": 0.0,
	"wheel_of_fortune": 0.0,
	"money_wheel": 0.0,
	"plinko": 0.0,
	"crash": 0.0,
	"dragon_tower": 0.0,
}

var machine_id: String = ""
var game_type: String = "roulette"
var copy_index: int = 1
var round_state: String = "IDLE" # IDLE | PLAYING | RESOLVING
var choice: Variant = null

var keypad: BetKeypad
var bet_button: BetButton
var _model: Node3D
var _ctrl: Node = null
var _sign_lbl: Label3D

func setup(p_id: String, p_game: String, p_copy: int) -> void:
	machine_id = p_id
	game_type = p_game
	copy_index = p_copy

func _gs() -> Node:
	return get_node_or_null("/root/GameState") if is_inside_tree() else null

func _net() -> Node:
	return get_node_or_null("/root/Net") if is_inside_tree() else null

func _cfg() -> Node:
	return get_node_or_null("/root/Config") if is_inside_tree() else null

func _i18n() -> Node:
	return get_node_or_null("/root/I18n") if is_inside_tree() else null

func _audio() -> Node:
	return get_node_or_null("/root/Audio") if is_inside_tree() else null

func _ready() -> void:
	var gs := _gs()
	var cfg := _cfg()
	var fl_num: int = int(gs.get("floor_num")) if gs != null else 1
	var model_path: String = MODEL_MAP.get(game_type, "")
	if not model_path.is_empty() and ResourceLoader.exists(model_path):
		var sc: PackedScene = load(model_path)
		if sc != null:
			_model = sc.instantiate()
			add_child(_model)

	if _model == null:
		return
	var height_drop: float = float(TABLE_HEIGHT_DROP.get(game_type, 0.12))
	if height_drop > 0.0:
		_model.position.y = -height_drop
		for anchor_name in ["KeypadAnchor", "BetButtonAnchor", "DealerAnchor"]:
			var anch := _model.find_child(anchor_name, true, false) as Node3D
			if anch != null:
				anch.position.y += height_drop
	_optimize_machine_perf(_model)
	_build_cabinet_collider()

	# Instantiate modular game controller
	var ctrl_path: String = CONTROLLER_MAP.get(game_type, "")
	if not ctrl_path.is_empty() and ResourceLoader.exists(ctrl_path):
		var cscript: Script = load(ctrl_path)
		if cscript != null:
			_ctrl = cscript.new()
			_ctrl.name = "GameController"
			add_child(_ctrl)
			if _ctrl.has_method("setup"):
				_ctrl.call("setup", self, _model, machine_id, fl_num)
	_apply_front_facing_to_proxies(_model)

	var fc: Dictionary = cfg.call("get_floor_config", fl_num) if cfg != null else {"min_bet": 50, "max_bet": 1000}
	var eff_min_init: int = int(gs.call("get_effective_min_bet", machine_id)) if (gs != null and gs.has_method("get_effective_min_bet")) else int(fc["min_bet"])
	var eff_max_init: int = int(gs.call("get_effective_max_bet", machine_id)) if gs != null else int(fc["max_bet"])
	var all_m: Dictionary = gs.get("machines") if gs != null else {}
	var mstate: Dictionary = all_m.get(machine_id, {"saved_bet": eff_min_init, "choice": null, "round_state": "IDLE"})
	choice = mstate.get("choice", null)
	if choice == null and _ctrl != null and _ctrl.has_method("get_default_choice"):
		var def_c: Variant = _ctrl.call("get_default_choice")
		if def_c != null:
			choice = def_c
	round_state = str(mstate.get("round_state", "IDLE"))

	# Mount unified BetKeypad
	var kp_anchor := _model.find_child("KeypadAnchor", true, false) as Node3D
	if kp_anchor != null:
		keypad = BetKeypad.new()
		keypad.machine_id = machine_id
		keypad.min_bet = eff_min_init
		keypad.max_bet = eff_max_init
		keypad.saved_bet = int(mstate.get("saved_bet", eff_min_init))
		kp_anchor.add_child(keypad)

	# Mount dedicated BetButton
	var bb_anchor := _model.find_child("BetButtonAnchor", true, false) as Node3D
	if bb_anchor != null:
		bet_button = BetButton.new()
		var act_key := "btn.start"
		if _ctrl != null and _ctrl.has_method("get_bet_button_key"):
			act_key = str(_ctrl.call("get_bet_button_key"))
		bet_button.action_key = act_key
		bet_button.on_pressed = _on_bet_button_pressed
		bb_anchor.add_child(bet_button)
		bet_button.set_bet_display(int(mstate.get("saved_bet", eff_min_init)))

	# Mount Marquee Sign
	var s_anchor := _model.find_child("SignAnchor", true, false) as Node3D
	if s_anchor != null:
		_sign_lbl = Label3D.new()
		_sign_lbl.font = UiFonts.main_font()
		_sign_lbl.font_size = 58
		_sign_lbl.pixel_size = 0.003
		_sign_lbl.modulate = Color("#FFD23F")
		_sign_lbl.outline_size = 0
		_sign_lbl.visibility_range_end = 19.0
		s_anchor.add_child(_sign_lbl)
		_refresh_sign()

	# Mount Puppet Dealer if table has DealerAnchor
	var d_anchor := _model.find_child("DealerAnchor", true, false) as Node3D
	if d_anchor != null:
		var p_sc: PackedScene = load("res://characters/puppet.tscn")
		if p_sc != null:
			var dealer := p_sc.instantiate() as PuppetAvatar
			dealer.body_color = Color("#6BC5F2") if game_type == "roulette" else (Color("#8AC999") if game_type == "blackjack" else Color("#B794F4"))
			dealer.hat_id = "visor" if game_type == "blackjack" else "top_hat"
			dealer.outfit_id = "dealer_suit"
			d_anchor.add_child(dealer)

	if _ctrl != null and _ctrl.has_method("apply_choice_visual"):
		_ctrl.call("apply_choice_visual", choice)

	var i18n_n := _i18n()
	if i18n_n != null and i18n_n.has_signal("locale_changed"):
		i18n_n.connect("locale_changed", _on_locale_changed)
	if gs != null and gs.has_signal("machine_state_changed"):
		gs.connect("machine_state_changed", _on_machine_state_changed)

# ── Controller Callback API ──────────────────────────────────────────────────
func request_choice(cval: Variant) -> void:
	if round_state != "IDLE":
		return
	var n := _net()
	if n != null:
		n.call("request_set_choice", machine_id, cval)

func request_action(act_payload: Variant) -> void:
	var n := _net()
	if n != null:
		n.call("request_round_action", machine_id, act_payload)

func request_bet() -> void:
	_on_bet_button_pressed()

func _on_bet_button_pressed() -> void:
	if keypad != null and keypad.has_draft():
		keypad.confirm_draft()
	var n := _net()
	if n != null:
		n.call("request_press_bet", machine_id)

func _on_machine_state_changed(mid: String, mstate: Dictionary) -> void:
	if mid != machine_id:
		return
	var gs := _gs()
	var cfg := _cfg()
	var fl_num: int = int(gs.get("floor_num")) if gs != null else 1
	var fc: Dictionary = cfg.call("get_floor_config", fl_num) if cfg != null else {"min_bet": 50, "max_bet": 1000}
	var eff_min: int = int(gs.call("get_effective_min_bet", machine_id)) if (gs != null and gs.has_method("get_effective_min_bet")) else int(fc["min_bet"])
	var sb := int(mstate.get("saved_bet", eff_min))
	choice = mstate.get("choice", choice)
	var prev_round_state := round_state
	round_state = str(mstate.get("round_state", "IDLE"))
	if prev_round_state != "IDLE" and round_state == "IDLE" and _ctrl != null and _ctrl.has_method("on_round_end"):
		_ctrl.call("on_round_end", {})
	if keypad != null and gs != null:
		var eff_max := int(gs.call("get_effective_max_bet", machine_id))
		var tm: Dictionary = gs.get("taser_machines")
		var has_taser := tm.has(machine_id)
		var gcm: String = str(gs.get("golden_chip_machine"))
		var has_gold := bool(gs.get("golden_chip_armed")) and (gcm.is_empty() or gcm == machine_id)
		if keypad.min_bet != eff_min:
			keypad.set_limits(eff_min, eff_max)
		if keypad.max_bet != eff_max or has_taser or has_gold:
			keypad.set_modifiers(eff_max, has_taser, has_gold)
		keypad.set_saved_bet(sb, str(mstate.get("clamped", "")))
	if bet_button != null:
		bet_button.set_bet_display(sb)
		bet_button.set_disabled(round_state != "IDLE")
	if _ctrl != null and _ctrl.has_method("apply_choice_visual"):
		_ctrl.call("apply_choice_visual", choice)

func show_keypad_error(msg: String) -> void:
	if keypad != null:
		keypad.show_message(msg, true, 2.2)

func play_round_start(outcome: Dictionary) -> void:
	round_state = "PLAYING"
	if bet_button != null:
		bet_button.set_disabled(true)
	if keypad != null:
		keypad.show_message(tr("keypad.playing"), false, 4.0)
	if _ctrl != null and _ctrl.has_method("on_round_start"):
		_ctrl.call("on_round_start", outcome)

func play_round_step(step_data: Dictionary) -> void:
	if _ctrl != null and _ctrl.has_method("on_round_step"):
		_ctrl.call("on_round_step", step_data)

func play_round_end(player_name: String, net_delta: int, outcome: Dictionary) -> void:
	round_state = "IDLE"
	if bet_button != null:
		bet_button.set_disabled(false)
	if _ctrl != null and _ctrl.has_method("on_round_end"):
		_ctrl.call("on_round_end", outcome)
	_spawn_floating_result(player_name, net_delta)
	var au := _audio()
	if au != null:
		if net_delta > 0:
			au.call("play_sfx", "win")
		elif net_delta < 0:
			au.call("play_sfx", "lose")
		else:
			au.call("play_sfx", "coin")

func _spawn_floating_result(pname: String, net_delta: int) -> void:
	var lbl := Label3D.new()
	lbl.font = UiFonts.main_font()
	lbl.font_size = 54
	lbl.pixel_size = 0.0045
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.text = "%s %s" % [pname, MoneyFmt.format_signed(net_delta)]
	lbl.modulate = Color("#3EE06B") if net_delta >= 0 else Color("#FF4D4D")
	lbl.outline_size = 8
	lbl.outline_modulate = Color("#0F0C18")
	lbl.position = Vector3(0.0, 2.35, 0.0)
	add_child(lbl)
	var tw := create_tween()
	tw.tween_property(lbl, "position:y", 3.15, 1.8)
	tw.parallel().tween_property(lbl, "modulate:a", 0.0, 1.8)
	tw.tween_callback(lbl.queue_free)

func _process(delta: float) -> void:
	if _ctrl == null or not _ctrl.has_method("tick"):
		return
	var cam := get_viewport().get_camera_3d()
	var dist := cam.global_position.distance_to(global_position) if cam != null else 0.0
	if round_state == "IDLE" and dist > 18.0:
		return
	_ctrl.call("tick", delta, round_state != "IDLE", dist)

func _on_locale_changed(_loc: String) -> void:
	_refresh_sign()
	if _ctrl != null and _ctrl.has_method("refresh_language"):
		_ctrl.call("refresh_language")

func _refresh_sign() -> void:
	if _sign_lbl != null:
		_sign_lbl.text = "%s #%d" % [tr("machine." + game_type), copy_index]

func _apply_front_facing_to_proxies(node: Node) -> void:
	if node == null:
		return
	if node is InteractProxy:
		var proxy := node as InteractProxy
		if not proxy.single_sided:
			proxy.set_front_facing(Vector3(0.0, 0.0, 1.0), 0.05, self)
	for c in node.get_children():
		_apply_front_facing_to_proxies(c)

func _optimize_machine_perf(node: Node) -> void:
	if node is GeometryInstance3D:
		var gi := node as GeometryInstance3D
		gi.visibility_range_end = 20.0
		var n := str(node.name)
		if n.begins_with("Choice_") or n.begins_with("Action_") or n.begins_with("Die_") or n.begins_with("Tile_") or n == "Ball":
			gi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			gi.visibility_range_end = 12.0
		else:
			gi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	for c in node.get_children():
		_optimize_machine_perf(c)

func _build_cabinet_collider() -> void:
	if _model == null:
		return
	var merged := AABB()
	var has_aabb := false
	var stack: Array[Node] = [_model]
	while not stack.is_empty():
		var cur: Node = stack.pop_back()
		var cname := str(cur.name)
		if cname == "KeypadAnchor" or cname == "BetButtonAnchor" or cname == "SignAnchor" or cname == "DealerAnchor":
			continue
		if cur is MeshInstance3D:
			var mi := cur as MeshInstance3D
			var local_aabb := mi.get_aabb()
			if local_aabb.size.length_squared() > 0.0001:
				var xform := _get_relative_transform(mi, _model)
				var transformed := _transform_aabb(local_aabb, xform)
				if not has_aabb:
					merged = transformed
					has_aabb = true
				else:
					merged = merged.merge(transformed)
		for child in cur.get_children():
			stack.append(child)
	if not has_aabb:
		return
	# Keep a clean solid cabinet body on Layer 1 (slightly inset in XZ so players never snag at keypad)
	var sx := maxf(0.55, merged.size.x - 0.10)
	var sy := clampf(merged.size.y, 0.85, 2.6)
	var sz := maxf(0.55, merged.size.z - 0.10)
	var center := merged.position + merged.size * 0.5
	center.y = sy * 0.5
	var body := StaticBody3D.new()
	body.name = "CabinetCollider"
	body.collision_layer = ColliderUtil.PROP_LAYER
	body.collision_mask = 0
	var cs := CollisionShape3D.new()
	var bx := BoxShape3D.new()
	bx.size = Vector3(sx, sy, sz)
	cs.shape = bx
	cs.position = center
	body.add_child(cs)
	_model.add_child(body)

func _get_relative_transform(node: Node3D, root: Node3D) -> Transform3D:
	var t := Transform3D.IDENTITY
	var cur: Node = node
	while cur != null and cur != root:
		if cur is Node3D:
			t = (cur as Node3D).transform * t
		cur = cur.get_parent()
	return t

func _transform_aabb(aabb: AABB, xf: Transform3D) -> AABB:
	var p := aabb.position
	var s := aabb.size
	var corners := [
		xf * Vector3(p.x, p.y, p.z),
		xf * Vector3(p.x + s.x, p.y, p.z),
		xf * Vector3(p.x, p.y + s.y, p.z),
		xf * Vector3(p.x, p.y, p.z + s.z),
		xf * Vector3(p.x + s.x, p.y + s.y, p.z),
		xf * Vector3(p.x + s.x, p.y, p.z + s.z),
		xf * Vector3(p.x, p.y + s.y, p.z + s.z),
		xf * Vector3(p.x + s.x, p.y + s.y, p.z + s.z),
	]
	var out := AABB(corners[0], Vector3.ZERO)
	for i in range(1, corners.size()):
		out = out.expand(corners[i])
	return out
