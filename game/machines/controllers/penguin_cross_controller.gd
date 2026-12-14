class_name PenguinCrossController
extends Node

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 2

var _penguin: Node3D
var _penguin_home: Vector3 = Vector3(-1.00, 0.955, 0.0)
var _floes: Array[Node3D] = []
var _floe_homes: Array[Vector3] = []
var _gold_fish: Node3D
var _shark_fin: Node3D
var _action_hop: Node3D
var _action_cash: Node3D
var _hop_lbl: Label3D
var _cash_lbl: Label3D

var _in_round: bool = false
var _current_step: int = 0
var _cracked_step: int = -1
var _hop_anim_t: float = 1.0
var _hop_from: Vector3 = Vector3.ZERO
var _hop_to: Vector3 = Vector3.ZERO
var _shark_angle: float = 0.0

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num

	_penguin = _model.find_child("Penguin", true, false) as Node3D
	if _penguin != null:
		_penguin_home = _penguin.position
	_gold_fish = _model.find_child("GoldFish", true, false) as Node3D
	_shark_fin = _model.find_child("SharkFin", true, false) as Node3D

	for i in range(6):
		var floe := _model.find_child("Floe_%d" % i, true, false) as Node3D
		_floes.append(floe)
		_floe_homes.append(floe.position if floe != null else Vector3(-0.64 + float(i) * 0.256, 0.885, 0.0))
		if floe != null:
			var lbl := Label3D.new()
			lbl.font = UiFonts.main_font()
			lbl.font_size = 26
			lbl.pixel_size = 0.0014
			lbl.text = "%sx" % str(PenguinCrossLogic.PENGUIN_STEPS[i]["mult"])
			lbl.modulate = Color("#0C4A6E")
			lbl.outline_size = 0
			lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			lbl.visibility_range_end = 6.5
			lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
			lbl.position = Vector3(0.0, 0.032, 0.0)
			floe.add_child(lbl)

	_action_hop = _model.find_child("Action_hop", true, false) as Node3D
	if _action_hop != null:
		var ph := InteractProxy.attach(_action_hop, Vector3(0.50, 0.10, 0.18), "btn.hop", func(_p): _send_action("hop"))
		ph.set("proxy_kind", "action")
		ph.set_meta("proxy_kind", "action")
		_hop_lbl = _make_btn_lbl(tr("btn.hop"))
		_action_hop.add_child(_hop_lbl)

	_action_cash = _model.find_child("Action_cashout", true, false) as Node3D
	if _action_cash != null:
		var pc := InteractProxy.attach(_action_cash, Vector3(0.50, 0.10, 0.18), "btn.cashout", func(_p): _send_action("cashout"))
		pc.set("proxy_kind", "action")
		pc.set_meta("proxy_kind", "action")
		_cash_lbl = _make_btn_lbl(tr("btn.cashout"))
		_action_cash.add_child(_cash_lbl)

	_set_actions_active(false)

func _make_btn_lbl(txt: String) -> Label3D:
	var l := Label3D.new()
	l.font = UiFonts.main_font()
	l.font_size = 26
	l.pixel_size = 0.0015
	l.text = txt
	l.modulate = Color("#FFFDF7")
	l.outline_size = 0
	l.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	l.visibility_range_end = 6.5
	l.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
	l.position = Vector3(0.0, 0.036, 0.0)
	return l

func _send_action(act: String) -> void:
	if not _in_round:
		return
	Audio.play_sfx("btn_press")
	if _machine != null and _machine.has_method("request_action"):
		_machine.call("request_action", {"action": act})
	else:
		Net.request_round_action(_machine_id, act)

func _set_actions_active(active: bool) -> void:
	_in_round = active
	if _action_hop != null:
		_action_hop.scale = Vector3.ONE if active else Vector3(0.92, 0.50, 0.92)
	if _action_cash != null:
		_action_cash.scale = Vector3.ONE if active else Vector3(0.92, 0.50, 0.92)

func _reset_floes() -> void:
	_cracked_step = -1
	for i in range(_floes.size()):
		if _floes[i] != null:
			_floes[i].position = _floe_homes[i]
			_floes[i].rotation = Vector3.ZERO

func _start_hop_to_step(step_num: int, safe: bool) -> void:
	_current_step = step_num
	_hop_from = _penguin.position if _penguin != null else _penguin_home
	var idx := clampi(step_num - 1, 0, _floe_homes.size() - 1)
	_hop_to = _floe_homes[idx] + Vector3(0.0, 0.06, 0.0)
	_hop_anim_t = 0.0
	if not safe:
		_cracked_step = idx

func get_default_choice() -> Variant:
	return null

func needs_choice() -> bool:
	return false

func has_valid_choice(_choice: Variant) -> bool:
	return true

func get_bet_button_key() -> String:
	return "btn.start"

func apply_choice_visual(_choice: Variant) -> void:
	pass

func on_round_start(round_data: Dictionary) -> void:
	_reset_floes()
	if _penguin != null:
		_penguin.position = _penguin_home
		_penguin.rotation = Vector3.ZERO
	var step_num := int(round_data.get("step", 1))
	var safe := bool(round_data.get("safe", true))
	_start_hop_to_step(step_num, safe)
	_set_actions_active(safe and not bool(round_data.get("reached_goal", false)))

func on_round_step(step_data: Dictionary) -> void:
	var act := str(step_data.get("action", "hop"))
	if act == "cashout":
		_set_actions_active(false)
		return
	var step_num := int(step_data.get("step", _current_step + 1))
	var safe := bool(step_data.get("safe", false))
	_start_hop_to_step(step_num, safe)
	_set_actions_active(safe and not bool(step_data.get("reached_goal", false)))

func on_round_end(end_data: Dictionary) -> void:
	_set_actions_active(false)
	if bool(end_data.get("cracked", false)):
		var step_num := int(end_data.get("step", _current_step))
		_cracked_step = clampi(step_num - 1, 0, _floes.size() - 1)

func tick(delta: float, is_active: bool, dist_to_player: float) -> void:
	if not is_active and dist_to_player > 16.0 and _hop_anim_t >= 1.0:
		return

	if _gold_fish != null:
		_gold_fish.rotation.y += delta * 1.8

	if _shark_fin != null:
		_shark_angle += delta * (2.4 if _cracked_step >= 0 else 0.9)
		_shark_fin.position.x = cos(_shark_angle) * 0.72
		_shark_fin.position.z = sin(_shark_angle) * 0.36
		_shark_fin.rotation.y = -_shark_angle

	if _hop_anim_t < 1.0 and _penguin != null:
		_hop_anim_t = minf(1.0, _hop_anim_t + delta / 0.38)
		var arc := sin(_hop_anim_t * PI) * 0.22
		_penguin.position = _hop_from.lerp(_hop_to, _hop_anim_t) + Vector3(0.0, arc, 0.0)

	if _cracked_step >= 0 and _cracked_step < _floes.size() and _floes[_cracked_step] != null:
		var floe := _floes[_cracked_step]
		floe.position.y = lerpf(floe.position.y, _floe_homes[_cracked_step].y - 0.14, clampf(delta * 4.0, 0.0, 1.0))
		floe.rotation.z = lerpf(floe.rotation.z, 0.42, clampf(delta * 4.0, 0.0, 1.0))
		if _penguin != null and _hop_anim_t >= 0.85:
			_penguin.position.y = lerpf(_penguin.position.y, _floe_homes[_cracked_step].y - 0.12, clampf(delta * 4.0, 0.0, 1.0))

func refresh_language() -> void:
	if _hop_lbl != null:
		_hop_lbl.text = tr("btn.hop")
	if _cash_lbl != null:
		_cash_lbl.text = tr("btn.cashout")
