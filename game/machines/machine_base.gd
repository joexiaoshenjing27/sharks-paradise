class_name CasinoMachine
extends Node3D

const MODEL_MAP := {
	"roulette": "res://assets/models/roulette.glb",
	"wheel_of_fortune": "res://assets/models/wheel_of_fortune.glb",
	"duck_race": "res://assets/models/duck_race.glb",
	"blackjack": "res://assets/models/blackjack.glb",
	"slots": "res://assets/models/slots.glb",
	"street_craps": "res://assets/models/street_craps.glb",
}

const ACTION_KEY_MAP := {
	"roulette": "btn.spin",
	"wheel_of_fortune": "btn.spin",
	"duck_race": "btn.start",
	"blackjack": "btn.deal",
	"slots": "btn.spin",
	"street_craps": "btn.roll",
}

var machine_id: String = ""
var game_type: String = "roulette"
var copy_index: int = 1
var round_state: String = "IDLE" # IDLE | PLAYING | RESOLVING
var choice: Variant = null

var keypad: BetKeypad
var bet_button: BetButton
var _model: Node3D
var _sign_lbl: Label3D
var _bj_dealer_lbl: Label3D
var _bj_player_lbl: Label3D
var _anim_t: float = 0.0
var _active_anim: Dictionary = {}

func setup(p_id: String, p_game: String, p_copy: int) -> void:
	machine_id = p_id
	game_type = p_game
	copy_index = p_copy

func _ready() -> void:
	var model_path: String = MODEL_MAP.get(game_type, "")
	if not model_path.is_empty() and ResourceLoader.exists(model_path):
		var sc: PackedScene = load(model_path)
		if sc != null:
			_model = sc.instantiate()
			add_child(_model)

	if _model == null:
		return
	_optimize_machine_perf(_model)

	var fc := Config.get_floor_config(GameState.floor_num)
	var mstate: Dictionary = GameState.machines.get(machine_id, {"saved_bet": int(fc["min_bet"]), "choice": null, "round_state": "IDLE"})
	choice = mstate.get("choice", null)
	round_state = str(mstate.get("round_state", "IDLE"))

	# Mount unified BetKeypad
	var kp_anchor := _model.find_child("KeypadAnchor", true, false) as Node3D
	if kp_anchor != null:
		keypad = BetKeypad.new()
		keypad.machine_id = machine_id
		keypad.min_bet = int(fc["min_bet"])
		keypad.max_bet = int(fc["max_bet"])
		keypad.saved_bet = int(mstate.get("saved_bet", int(fc["min_bet"])))
		kp_anchor.add_child(keypad)

	# Mount dedicated BetButton
	var bb_anchor := _model.find_child("BetButtonAnchor", true, false) as Node3D
	if bb_anchor != null:
		bet_button = BetButton.new()
		bet_button.action_key = ACTION_KEY_MAP.get(game_type, "btn.start")
		bet_button.on_pressed = _on_bet_button_pressed
		bb_anchor.add_child(bet_button)
		bet_button.set_bet_display(int(mstate.get("saved_bet", int(fc["min_bet"]))))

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
			dealer.body_color = Color("#3B82F6") if game_type == "roulette" else Color("#10B981")
			dealer.hat_id = "top_hat"
			d_anchor.add_child(dealer)

	_wire_game_controls()
	I18n.locale_changed.connect(func(_l): _refresh_sign())
	GameState.machine_state_changed.connect(_on_machine_state_changed)

func _wire_game_controls() -> void:
	match game_type:
		"roulette":
			for pair in [
				["Choice_red", "red", "roulette.red"],
				["Choice_black", "black", "roulette.black"],
				["Choice_even", "even", "roulette.even"],
				["Choice_odd", "odd", "roulette.odd"],
				["Choice_low", "low", "roulette.low"],
				["Choice_high", "high", "roulette.high"],
				["Choice_zero", "num:0", "roulette.zero"],
			]:
				var n := _model.find_child(pair[0], true, false) as Node3D
				if n != null:
					var cval: String = pair[1]
					InteractProxy.attach(n, Vector3(0.36, 0.06, 0.22), pair[2], func(_p): _pick_choice(cval))
		"duck_race":
			for i in range(4):
				var n := _model.find_child("Choice_%d" % i, true, false) as Node3D
				if n != null:
					var lane_idx := i
					InteractProxy.attach(n, Vector3(0.36, 0.08, 0.18), "duck.lane.%d" % i, func(_p): _pick_choice(lane_idx))
		"street_craps":
			for pair in [
				["Choice_pass", "pass", "craps.pass"],
				["Choice_dont_pass", "dont_pass", "craps.dont_pass"],
				["Choice_field", "field", "craps.field"],
				["Choice_seven", "seven", "craps.seven"],
			]:
				var n := _model.find_child(pair[0], true, false) as Node3D
				if n != null:
					var cval: String = pair[1]
					InteractProxy.attach(n, Vector3(0.40, 0.08, 0.24), pair[2], func(_p): _pick_choice(cval))
		"blackjack":
			for pair in [["Action_hit", "hit", "btn.hit"], ["Action_stand", "stand", "btn.stand"], ["Action_double", "double", "btn.double"]]:
				var n := _model.find_child(pair[0], true, false) as Node3D
				if n != null:
					var act: String = pair[1]
					var l3 := Label3D.new()
					l3.text = tr(pair[2])
					l3.font = UiFonts.main_font()
					l3.font_size = 28
					l3.pixel_size = 0.0014
					l3.position = Vector3(0, 0.04, 0)
					l3.rotation_degrees = Vector3(-90, 0, 0)
					n.add_child(l3)
					InteractProxy.attach(n, Vector3(0.36, 0.10, 0.18), pair[2], func(_p): Net.request_round_action(machine_id, act))
			var da := _model.find_child("DealerCardAnchor", true, false) as Node3D
			var pa := _model.find_child("PlayerCardAnchor", true, false) as Node3D
			if da != null:
				_bj_dealer_lbl = _make_card_lbl(da)
			if pa != null:
				_bj_player_lbl = _make_card_lbl(pa)

func _make_card_lbl(parent: Node3D) -> Label3D:
	var l := Label3D.new()
	l.font = UiFonts.main_font()
	l.font_size = 44
	l.pixel_size = 0.0022
	l.modulate = Color.WHITE
	l.outline_size = 6
	l.outline_modulate = Color("#0F0C18")
	l.rotation_degrees = Vector3(-90, 0, 0)
	l.position = Vector3(0, 0.02, 0)
	parent.add_child(l)
	return l

func _pick_choice(cval: Variant) -> void:
	Audio.play_sfx("key_click")
	Net.request_set_choice(machine_id, cval)

func _on_bet_button_pressed() -> void:
	if keypad != null and keypad.has_draft():
		keypad.confirm_draft()
	Net.request_press_bet(machine_id)

func _on_machine_state_changed(mid: String, mstate: Dictionary) -> void:
	if mid != machine_id:
		return
	var sb := int(mstate.get("saved_bet", 50))
	choice = mstate.get("choice", null)
	round_state = str(mstate.get("round_state", "IDLE"))
	if keypad != null:
		keypad.set_saved_bet(sb, str(mstate.get("clamped", "")))
	if bet_button != null:
		bet_button.set_bet_display(sb)
		bet_button.set_disabled(round_state != "IDLE")

func show_keypad_error(msg: String) -> void:
	if keypad != null:
		keypad.show_message(msg, true, 2.2)

func play_round_start(outcome: Dictionary) -> void:
	round_state = "PLAYING"
	if bet_button != null:
		bet_button.set_disabled(true)
	if keypad != null:
		keypad.show_message(tr("keypad.playing"), false, 4.0)
	_anim_t = 0.0
	_active_anim = outcome.duplicate(true)
	if game_type == "blackjack":
		_update_blackjack_cards(outcome)

func play_round_step(step_data: Dictionary) -> void:
	if game_type == "blackjack":
		_update_blackjack_cards(step_data)
	elif game_type == "street_craps":
		_anim_t = 0.0
		_active_anim = step_data.duplicate(true)

func play_round_end(player_name: String, net_delta: int, outcome: Dictionary) -> void:
	round_state = "IDLE"
	if bet_button != null:
		bet_button.set_disabled(false)
	if game_type == "blackjack":
		_update_blackjack_cards(outcome)
	_spawn_floating_result(player_name, net_delta)
	if net_delta > 0:
		Audio.play_sfx("win")
	elif net_delta < 0:
		Audio.play_sfx("lose")
	else:
		Audio.play_sfx("coin")

func _update_blackjack_cards(d: Dictionary) -> void:
	if _bj_dealer_lbl != null and d.has("dealer_cards"):
		_bj_dealer_lbl.text = _fmt_cards(d["dealer_cards"], bool(d.get("hide_hole", false)))
	if _bj_player_lbl != null and d.has("player_cards"):
		_bj_player_lbl.text = _fmt_cards(d["player_cards"], false)

func _fmt_cards(cards: Array, hide_second: bool) -> String:
	var parts: Array[String] = []
	for i in range(cards.size()):
		if hide_second and i == 1:
			parts.append("??")
		else:
			var c: Dictionary = cards[i]
			parts.append("%s%s" % [str(c.get("rank", "")), str(c.get("suit", ""))])
	return " ".join(parts)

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
	# Throttle idle animations beyond 18 m from active camera
	var cam := get_viewport().get_camera_3d()
	if round_state == "IDLE":
		if cam != null and cam.global_position.distance_to(global_position) > 18.0:
			return
		return

	_anim_t += delta
	match game_type:
		"roulette":
			var rotor := _model.find_child("Rotor", true, false) as Node3D
			var bp := _model.find_child("BallPivot", true, false) as Node3D
			var u := clampf(_anim_t / 1.4, 0.0, 1.0)
			var ease_u := 1.0 - pow(1.0 - u, 3.0)
			var target_idx := int(_active_anim.get("pocket_index", 0))
			if rotor != null:
				rotor.rotation.y = ease_u * TAU * 3.0
			if bp != null:
				var end_ang := RouletteLogic.target_ball_angle_for_pocket(target_idx, rotor.rotation.y if rotor else 0.0)
				bp.rotation.y = lerpf(-TAU * 4.0, end_ang, ease_u)
		"wheel_of_fortune":
			var wr := _model.find_child("WheelRotor", true, false) as Node3D
			var u := clampf(_anim_t / 1.5, 0.0, 1.0)
			var ease_u := 1.0 - pow(1.0 - u, 3.0)
			var seg_idx := int(_active_anim.get("segment_index", 0))
			if wr != null:
				wr.rotation.z = ease_u * (TAU * 3.0 + WheelOfFortuneLogic.target_wheel_z_for_segment(seg_idx))
		"duck_race":
			var profiles: Array = _active_anim.get("profiles", [])
			for i in range(mini(4, profiles.size())):
				var dnode := _model.find_child("Duck_%d" % i, true, false) as Node3D
				if dnode != null:
					var prog := DuckRaceLogic.evaluate_progress(profiles[i], _anim_t * 2.8)
					dnode.position.x = lerpf(-0.88, 0.90, clampf(prog, 0.0, 1.05))
		"slots":
			var stops: Array = _active_anim.get("stops", [0, 0, 0])
			for i in range(3):
				var rn := _model.find_child("Reel_%d" % i, true, false) as Node3D
				if rn != null:
					var dur := 0.8 + float(i) * 0.35
					var u := clampf(_anim_t / dur, 0.0, 1.0)
					var ease_u := 1.0 - pow(1.0 - u, 3.0)
					rn.rotation.x = ease_u * (TAU * 4.0 + SlotsLogic.target_reel_x_for_stop(int(stops[i])))
		"street_craps":
			var d1 := _model.find_child("Die_0", true, false) as Node3D
			var d2 := _model.find_child("Die_1", true, false) as Node3D
			var u := clampf(_anim_t / 0.85, 0.0, 1.0)
			var p1 := int(_active_anim.get("d1", 1))
			var p2 := int(_active_anim.get("d2", 1))
			if d1 != null and StreetCrapsLogic.DIE_FACE_ROTATIONS.has(p1):
				var r1: Vector2 = StreetCrapsLogic.DIE_FACE_ROTATIONS[p1]
				d1.rotation = Vector3(r1.x + (1.0 - u) * TAU * 2.0, 0.0, r1.y + (1.0 - u) * TAU)
			if d2 != null and StreetCrapsLogic.DIE_FACE_ROTATIONS.has(p2):
				var r2: Vector2 = StreetCrapsLogic.DIE_FACE_ROTATIONS[p2]
				d2.rotation = Vector3(r2.x + (1.0 - u) * TAU * 2.0, 0.0, r2.y + (1.0 - u) * TAU)

func _refresh_sign() -> void:
	if _sign_lbl != null:
		_sign_lbl.text = "%s #%d" % [tr("machine." + game_type), copy_index]

func _optimize_machine_perf(node: Node) -> void:
	if node is GeometryInstance3D:
		var gi := node as GeometryInstance3D
		gi.visibility_range_end = 20.0
		var n := str(node.name)
		if n.begins_with("Choice_") or n.begins_with("Action_") or n.begins_with("Die_") or n == "Ball":
			gi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			gi.visibility_range_end = 12.0
		else:
			gi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	for c in node.get_children():
		_optimize_machine_perf(c)
