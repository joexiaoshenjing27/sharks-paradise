class_name StreetCrapsController
extends Node

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 1

var _die0: Node3D
var _die1: Node3D
var _puck: Node3D
var _puck_off_pos: Vector3 = Vector3(-0.86, 0.846, -0.02)
var _point_anchors: Dictionary = {}
var _choice_nodes: Dictionary = {}
var _choice_labels: Array[Dictionary] = []
var _action_roll: Node3D
var _action_roll_lbl: Label3D

var _needs_point_roll: bool = false
var _animating: bool = false
var _anim_t: float = 0.0
var _roll_dur: float = 0.92
var _d1_val: int = 1
var _d2_val: int = 1
var _die0_home: Vector3 = Vector3(-0.22, 0.885, -0.02)
var _die1_home: Vector3 = Vector3(0.22, 0.885, -0.02)

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num

	_die0 = _model.find_child("Die_0", true, false) as Node3D
	_die1 = _model.find_child("Die_1", true, false) as Node3D
	if _die0 != null:
		_die0_home = _die0.position
	if _die1 != null:
		_die1_home = _die1.position

	_puck = _model.find_child("PointPuck", true, false) as Node3D
	var off_a := _model.find_child("PuckOffAnchor", true, false) as Node3D
	if off_a != null:
		_puck_off_pos = off_a.position
	_set_puck_point(null)

	# Point box labels (4, 5, 6, 8, 9, 10)
	for pnum in [4, 5, 6, 8, 9, 10]:
		var pa := _model.find_child("PointAnchor_%d" % pnum, true, false) as Node3D
		if pa != null:
			_point_anchors[pnum] = pa.position
			var pl := Label3D.new()
			pl.font = UiFonts.main_font()
			pl.font_size = 38
			pl.pixel_size = 0.0020
			pl.text = str(pnum)
			pl.modulate = Color("#FACC15")
			pl.outline_size = 0
			pl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			pl.visibility_range_end = 12.0
			pl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
			pl.position = Vector3(0.0, -0.012, 0.0)
			pa.add_child(pl)

	# 4 choice pads
	for spec in [
		["Choice_pass", "pass", "craps.pass"],
		["Choice_dont_pass", "dont_pass", "craps.dont_pass"],
		["Choice_field", "field", "craps.field"],
		["Choice_seven", "seven", "craps.seven"],
	]:
		var btn := _model.find_child(str(spec[0]), true, false) as Node3D
		if btn != null:
			var cid: String = str(spec[1])
			var lkey: String = str(spec[2])
			_choice_nodes[cid] = btn
			var proxy := InteractProxy.attach(btn, Vector3(0.40, 0.08, 0.24), lkey, func(_p): _pick_bet(cid))
			proxy.set("proxy_kind", "choice")
			proxy.set_meta("proxy_kind", "choice")
			var lbl := Label3D.new()
			lbl.font = UiFonts.main_font()
			lbl.font_size = 24
			lbl.pixel_size = 0.0014
			lbl.text = tr(lkey)
			lbl.modulate = Color("#FFFDF7")
			lbl.outline_size = 0
			lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			lbl.visibility_range_end = 6.5
			lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
			lbl.position = Vector3(0.0, 0.025, 0.0)
			btn.add_child(lbl)
			_choice_labels.append({"lbl": lbl, "key": lkey})

	# Interactive Point-phase ROLL AGAIN button
	_action_roll = _model.find_child("Action_roll", true, false) as Node3D
	if _action_roll != null:
		var proxy := InteractProxy.attach(_action_roll, Vector3(0.46, 0.12, 0.18), "btn.roll_again", func(_p): _send_roll_action())
		proxy.set("proxy_kind", "action")
		proxy.set_meta("proxy_kind", "action")
		_action_roll_lbl = Label3D.new()
		_action_roll_lbl.font = UiFonts.main_font()
		_action_roll_lbl.font_size = 26
		_action_roll_lbl.pixel_size = 0.0015
		_action_roll_lbl.text = tr("btn.roll_again")
		_action_roll_lbl.modulate = Color("#0F172A")
		_action_roll_lbl.outline_size = 0
		_action_roll_lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_action_roll_lbl.visibility_range_end = 6.5
		_action_roll_lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		_action_roll_lbl.position = Vector3(0.0, 0.032, 0.0)
		_action_roll.add_child(_action_roll_lbl)
		_set_roll_btn_active(false)

func _pick_bet(cid: String) -> void:
	Audio.play_sfx("key_click")
	if _machine != null and _machine.has_method("request_choice"):
		_machine.call("request_choice", cid)
	else:
		Net.request_set_choice(_machine_id, cid)

func _send_roll_action() -> void:
	if not _needs_point_roll or _animating:
		return
	Audio.play_sfx("btn_press")
	if _machine != null and _machine.has_method("request_action"):
		_machine.call("request_action", {"action": "roll"})
	else:
		Net.request_round_action(_machine_id, "roll")

func _set_roll_btn_active(active: bool) -> void:
	_needs_point_roll = active
	if _action_roll != null:
		_action_roll.scale = Vector3.ONE if active else Vector3(0.90, 0.45, 0.90)

func _set_puck_point(pt: Variant) -> void:
	if _puck == null:
		return
	if pt != null and _point_anchors.has(int(pt)):
		_puck.position = _point_anchors[int(pt)]
		_puck.rotation.x = 0.0 # White ON side up
	else:
		_puck.position = _puck_off_pos
		_puck.rotation.x = PI  # Black OFF side up

func _trigger_dice_anim(d1: int, d2: int) -> void:
	_d1_val = clampi(d1, 1, 6)
	_d2_val = clampi(d2, 1, 6)
	_animating = true
	_anim_t = 0.0

func _snap_dice_faces() -> void:
	if _die0 != null and StreetCrapsLogic.DIE_FACE_ROTATIONS.has(_d1_val):
		var r1: Vector2 = StreetCrapsLogic.DIE_FACE_ROTATIONS[_d1_val]
		_die0.rotation = Vector3(r1.x, 0.0, r1.y)
		_die0.position = _die0_home
	if _die1 != null and StreetCrapsLogic.DIE_FACE_ROTATIONS.has(_d2_val):
		var r2: Vector2 = StreetCrapsLogic.DIE_FACE_ROTATIONS[_d2_val]
		_die1.rotation = Vector3(r2.x, 0.0, r2.y)
		_die1.position = _die1_home

func get_default_choice() -> Variant:
	return null

func needs_choice() -> bool:
	return true

func has_valid_choice(choice: Variant) -> bool:
	return str(choice) in ["pass", "dont_pass", "field", "seven"]

func get_bet_button_key() -> String:
	return "btn.roll"

func apply_choice_visual(choice: Variant) -> void:
	var sel := str(choice) if choice != null else ""
	for cid in _choice_nodes.keys():
		var n: Node3D = _choice_nodes[cid]
		if n != null:
			n.scale = Vector3(1.06, 1.35, 1.06) if cid == sel else Vector3.ONE

func on_round_start(round_data: Dictionary) -> void:
	_trigger_dice_anim(int(round_data.get("d1", 1)), int(round_data.get("d2", 1)))
	var pt: Variant = round_data.get("point", null)
	_set_puck_point(pt)
	_set_roll_btn_active(bool(round_data.get("needs_roll", pt != null)))

func on_round_step(step_data: Dictionary) -> void:
	_trigger_dice_anim(int(step_data.get("d1", 1)), int(step_data.get("d2", 1)))
	var pt: Variant = step_data.get("point", null)
	_set_puck_point(pt)
	_set_roll_btn_active(bool(step_data.get("needs_roll", pt != null)))

func on_round_end(end_data: Dictionary) -> void:
	_d1_val = int(end_data.get("d1", _d1_val))
	_d2_val = int(end_data.get("d2", _d2_val))
	_animating = false
	_snap_dice_faces()
	_set_puck_point(null)
	_set_roll_btn_active(false)

func tick(delta: float, _is_active: bool, _dist_to_player: float) -> void:
	if not _animating:
		return
	_anim_t += delta
	var u := clampf(_anim_t / _roll_dur, 0.0, 1.0)
	var bounce := absf(sin(u * PI * 3.0)) * 0.22 * (1.0 - u)
	var z_rebound := -sin(u * PI) * 0.32
	if _die0 != null and StreetCrapsLogic.DIE_FACE_ROTATIONS.has(_d1_val):
		var r1: Vector2 = StreetCrapsLogic.DIE_FACE_ROTATIONS[_d1_val]
		_die0.rotation = Vector3(r1.x + (1.0 - u) * TAU * 2.0, 0.0, r1.y + (1.0 - u) * TAU)
		_die0.position = _die0_home + Vector3(0.0, bounce, z_rebound)
	if _die1 != null and StreetCrapsLogic.DIE_FACE_ROTATIONS.has(_d2_val):
		var r2: Vector2 = StreetCrapsLogic.DIE_FACE_ROTATIONS[_d2_val]
		_die1.rotation = Vector3(r2.x + (1.0 - u) * TAU * 2.0, 0.0, r2.y + (1.0 - u) * TAU)
		_die1.position = _die1_home + Vector3(0.0, bounce * 1.08, z_rebound * 0.92)
	if u >= 1.0:
		_animating = false
		_snap_dice_faces()

func refresh_language() -> void:
	for entry in _choice_labels:
		var lbl: Label3D = entry["lbl"]
		if is_instance_valid(lbl):
			lbl.text = tr(str(entry["key"]))
	if _action_roll_lbl != null:
		_action_roll_lbl.text = tr("btn.roll_again")
