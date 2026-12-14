class_name DuckRaceController
extends Node

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 1

var _ducks: Array[Node3D] = []
var _duck_base_y: Array[float] = []
var _choice_nodes: Array[Node3D] = []
var _choice_labels: Array[Label3D] = []
var _gate: Node3D
var _strobe: MeshInstance3D
var _strobe_mat: StandardMaterial3D

var _animating: bool = false
var _anim_t: float = 0.0
var _profiles: Array = []
var _winner_idx: int = 0
var _strobe_t: float = 0.0
var _selected_lane: int = -1

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num

	_gate = _model.find_child("StartGate", true, false) as Node3D
	_strobe = _model.find_child("StrobeBar", true, false) as MeshInstance3D
	if _strobe != null:
		_strobe_mat = StandardMaterial3D.new()
		_strobe_mat.albedo_color = Color("#F8FAFC")
		_strobe_mat.emission_enabled = true
		_strobe_mat.emission = Color("#FACC15")
		_strobe_mat.emission_energy_multiplier = 0.6
		_strobe.material_override = _strobe_mat
		_strobe.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	for i in range(4):
		var d := _model.find_child("Duck_%d" % i, true, false) as Node3D
		_ducks.append(d)
		_duck_base_y.append(d.position.y if d != null else 0.945)

		var btn := _model.find_child("Choice_%d" % i, true, false) as Node3D
		_choice_nodes.append(btn)
		if btn != null:
			var lane := i
			var proxy := InteractProxy.attach(btn, Vector3(0.38, 0.10, 0.18), "duck.lane.%d" % i, func(_p): _pick_lane(lane))
			proxy.set("proxy_kind", "choice")
			proxy.set_meta("proxy_kind", "choice")
			var lbl := Label3D.new()
			lbl.font = UiFonts.main_font()
			lbl.font_size = 24
			lbl.pixel_size = 0.0014
			lbl.text = tr("duck.lane.%d" % i)
			lbl.modulate = Color("#0F172A") if i == 0 else Color("#FFFDF7")
			lbl.outline_size = 0
			lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			lbl.visibility_range_end = 6.5
			lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
			lbl.position = Vector3(0.0, 0.032, 0.0)
			btn.add_child(lbl)
			_choice_labels.append(lbl)
		else:
			_choice_labels.append(null)

func _pick_lane(lane: int) -> void:
	Audio.play_sfx("key_click")
	if _machine != null and _machine.has_method("request_choice"):
		_machine.call("request_choice", lane)
	else:
		Net.request_set_choice(_machine_id, lane)

func get_default_choice() -> Variant:
	return null

func needs_choice() -> bool:
	return true

func has_valid_choice(choice: Variant) -> bool:
	return choice != null and int(choice) >= 0 and int(choice) <= 3

func get_bet_button_key() -> String:
	return "btn.start"

func apply_choice_visual(choice: Variant) -> void:
	_selected_lane = int(choice) if choice != null else -1
	for i in range(_choice_nodes.size()):
		var n := _choice_nodes[i]
		if n != null:
			n.scale = Vector3(1.08, 1.35, 1.08) if i == _selected_lane else Vector3.ONE

func on_round_start(round_data: Dictionary) -> void:
	_animating = true
	_anim_t = 0.0
	_strobe_t = 0.0
	_profiles = round_data.get("profiles", [])
	_winner_idx = int(round_data.get("winner_index", 0))
	for i in range(_ducks.size()):
		if _ducks[i] != null:
			_ducks[i].position.x = -0.92
			_ducks[i].position.y = _duck_base_y[i]

func on_round_step(_step_data: Dictionary) -> void:
	pass

func on_round_end(end_data: Dictionary) -> void:
	_animating = false
	_winner_idx = int(end_data.get("winner_index", _winner_idx))
	_strobe_t = 1.6
	if _gate != null:
		_gate.rotation.z = 0.0

func tick(delta: float, is_active: bool, dist_to_player: float) -> void:
	if _strobe_t > 0.0 and _strobe_mat != null:
		_strobe_t = maxf(0.0, _strobe_t - delta)
		_strobe_mat.emission_energy_multiplier = 0.6 + absf(sin(_strobe_t * 20.0)) * 2.5

	if not _animating:
		if not is_active and dist_to_player > 16.0:
			return
		# Gentle idle bob on water
		var t := Time.get_ticks_msec() * 0.003
		for i in range(_ducks.size()):
			var d := _ducks[i]
			if d != null:
				d.position.y = _duck_base_y[i] + sin(t + float(i) * 1.4) * 0.010
		return

	_anim_t += delta
	# Flip starting gate up 90 deg in first 0.3s
	if _gate != null:
		var gu := clampf(_anim_t / 0.30, 0.0, 1.0)
		_gate.rotation.z = lerpf(0.0, PI * 0.5, gu)

	var race_t := maxf(0.0, _anim_t - 0.25)
	for i in range(mini(4, _profiles.size())):
		var d := _ducks[i]
		if d != null:
			var prog := DuckRaceLogic.evaluate_progress(_profiles[i], race_t)
			d.position.x = lerpf(-0.92, 0.94, clampf(prog, 0.0, 1.05))
			# Bobbing + slight pitch rock while swimming
			d.position.y = _duck_base_y[i] + absf(sin(race_t * 10.0 + float(i))) * 0.022
			d.rotation.z = sin(race_t * 9.0 + float(i)) * 0.08

func refresh_language() -> void:
	for i in range(_choice_labels.size()):
		if _choice_labels[i] != null:
			_choice_labels[i].text = tr("duck.lane.%d" % i)
