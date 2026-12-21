class_name SlotsController
extends Node

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 1

var _reels: Array[Node3D] = []
var _lever: Node3D
var _tray_anchor: Node3D
var _coins: Array[Node3D] = []

var _animating: bool = false
var _anim_t: float = 0.0
var _lever_t: float = 0.0
var _stops: Array = [0, 0, 0]
var _start_x: Array[float] = [0.0, 0.0, 0.0]
var _target_x: Array[float] = [0.0, 0.0, 0.0]
var _reel_durs: Array[float] = [1.55, 1.98, 2.42]
var _stopped_flags: Array[bool] = [true, true, true]

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num

	for i in range(3):
		var r := _model.find_child("Reel_%d" % i, true, false) as Node3D
		_reels.append(r)
	_lever = _model.find_child("LeverPivot", true, false) as Node3D
	_tray_anchor = _model.find_child("CoinTrayAnchor", true, false) as Node3D

	if _lever != null:
		var proxy := InteractProxy.attach(_lever, Vector3(0.32, 0.65, 0.32), "btn.spin", func(_p): _pull_lever(), "", Vector3(0.0, 0.25, 0.0))
		proxy.set("proxy_kind", "action")
		proxy.set_meta("proxy_kind", "action")

func _pull_lever() -> void:
	if _animating or (_machine != null and str(_machine.get("round_state")) != "IDLE"):
		return
	_lever_t = 0.32
	Audio.play_sfx("btn_press")
	if _machine != null and _machine.has_method("request_bet"):
		_machine.call("request_bet")
	else:
		Net.request_press_bet(_machine_id)

func get_default_choice() -> Variant:
	return null

func needs_choice() -> bool:
	return false

func has_valid_choice(_choice: Variant) -> bool:
	return true

func get_bet_button_key() -> String:
	return "btn.spin"

func apply_choice_visual(_choice: Variant) -> void:
	pass

func on_round_start(round_data: Dictionary) -> void:
	_animating = true
	_anim_t = 0.0
	_lever_t = 0.32
	_clear_coins()
	_stops = round_data.get("stops", [0, 0, 0])
	var has_suspense := bool(round_data.get("has_suspense", false))
	_reel_durs = [1.55, 1.98, 3.15 if has_suspense else 2.42]
	_stopped_flags = [false, false, false]
	for i in range(3):
		var cur := _reels[i].rotation.x if _reels[i] != null else 0.0
		_start_x[i] = cur
		var goal := SlotsLogic.target_reel_x_for_stop(int(_stops[i]))
		var delta_mod := fposmod(goal - fposmod(cur, TAU), TAU)
		_target_x[i] = cur + TAU * float(4 + i) + delta_mod

func on_round_step(_step_data: Dictionary) -> void:
	pass

func on_round_end(end_data: Dictionary) -> void:
	_animating = false
	var stops: Array = end_data.get("stops", _stops)
	for i in range(mini(3, stops.size())):
		if _reels[i] != null:
			_reels[i].rotation.x = SlotsLogic.target_reel_x_for_stop(int(stops[i]))
	if int(end_data.get("payout", 0)) > 0:
		_spawn_coin_burst()

func _clear_coins() -> void:
	for c in _coins:
		if is_instance_valid(c):
			c.queue_free()
	_coins.clear()

func _spawn_coin_burst() -> void:
	if _tray_anchor == null:
		return
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.032
	cyl.bottom_radius = 0.032
	cyl.height = 0.010
	cyl.radial_segments = 10
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#FACC15")
	mat.metallic = 0.6
	mat.roughness = 0.32
	for i in range(6):
		var mi := MeshInstance3D.new()
		mi.mesh = cyl
		mi.material_override = mat
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.visibility_range_end = 10.0
		mi.position = Vector3(-0.22 + float(i) * 0.088, 0.02 + float(i % 2) * 0.012, 0.0)
		_tray_anchor.add_child(mi)
		_coins.append(mi)

func tick(delta: float, is_active: bool, dist_to_player: float) -> void:
	if _lever != null:
		if _lever_t > 0.0:
			_lever_t = maxf(0.0, _lever_t - delta)
			_lever.rotation.x = sin((_lever_t / 0.32) * PI) * 0.85
		else:
			_lever.rotation.x = 0.0

	if not _animating:
		if not is_active and dist_to_player > 16.0:
			return
		return

	_anim_t += delta
	for i in range(3):
		var r := _reels[i]
		if r == null:
			continue
		var dur := _reel_durs[i]
		var u := clampf(_anim_t / dur, 0.0, 1.0)
		var ease_u := 1.0 - pow(1.0 - u, 3.0)
		# Crisp overshoot bounce at stop
		var bounce := sin(clampf((u - 0.88) / 0.12, 0.0, 1.0) * PI) * 0.08 if u > 0.88 else 0.0
		r.rotation.x = lerpf(_start_x[i], _target_x[i], ease_u) + bounce
		if u >= 1.0 and not _stopped_flags[i]:
			_stopped_flags[i] = true
			if dist_to_player < 12.0:
				Audio.play_sfx("tick", 0.06)

func refresh_language() -> void:
	pass
