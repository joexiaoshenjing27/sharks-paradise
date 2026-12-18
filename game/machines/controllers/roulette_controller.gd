class_name RouletteController
extends Node

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 1

var _rotor: Node3D
var _ball_pivot: Node3D
var _ball: Node3D
var _dolly: Node3D
var _spot_nodes: Dictionary = {}
var _spot_chips: Dictionary = {}
var _spot_labels: Array[Dictionary] = []
var _selected_spots: Array[String] = []

var _animating: bool = false
var _anim_t: float = 0.0
var _spin_dur: float = 3.2
var _target_pocket: int = 0
var _target_number: int = 0
var _start_rotor_y: float = 0.0
var _target_rotor_y: float = 0.0
var _start_ball_y: float = 0.0
var _target_ball_y: float = 0.0
var _dolly_home: Vector3 = Vector3.ZERO

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num

	_rotor = _model.find_child("Rotor", true, false) as Node3D
	_ball_pivot = _model.find_child("BallPivot", true, false) as Node3D
	_ball = _model.find_child("Ball", true, false) as Node3D
	_dolly = _model.find_child("Dolly", true, false) as Node3D
	if _dolly != null:
		_dolly_home = _dolly.position

	# Wire outside & zero spots
	var outside_specs: Array = [
		["Choice_zero", "num:0", "roulette.zero", Vector3(0.072, 0.008, 0.30)],
		["Choice_red", "red", "roulette.red", Vector3(0.13, 0.008, 0.13)],
		["Choice_black", "black", "roulette.black", Vector3(0.13, 0.008, 0.13)],
		["Choice_even", "even", "roulette.even", Vector3(0.13, 0.008, 0.13)],
		["Choice_odd", "odd", "roulette.odd", Vector3(0.13, 0.008, 0.13)],
		["Choice_low", "low", "roulette.low", Vector3(0.13, 0.008, 0.13)],
		["Choice_high", "high", "roulette.high", Vector3(0.13, 0.008, 0.13)],
		["Choice_dozen1", "dozen1", "roulette.dozen1", Vector3(0.26, 0.008, 0.10)],
		["Choice_dozen2", "dozen2", "roulette.dozen2", Vector3(0.26, 0.008, 0.10)],
		["Choice_dozen3", "dozen3", "roulette.dozen3", Vector3(0.26, 0.008, 0.10)],
		["Choice_col1", "col1", "roulette.col1", Vector3(0.072, 0.008, 0.09)],
		["Choice_col2", "col2", "roulette.col2", Vector3(0.072, 0.008, 0.09)],
		["Choice_col3", "col3", "roulette.col3", Vector3(0.072, 0.008, 0.09)],
	]
	for spec in outside_specs:
		var node := _model.find_child(str(spec[0]), true, false) as Node3D
		if node != null:
			var spot_id: String = str(spec[1])
			var lkey: String = str(spec[2])
			var bsize: Vector3 = spec[3]
			_spot_nodes[spot_id] = node
			_attach_choice_proxy(node, bsize, lkey, "", func(_p): _toggle_spot(spot_id))
			var lbl := _make_felt_label(tr(lkey), 22, 0.0011, 6.5)
			node.add_child(lbl)
			_spot_labels.append({"lbl": lbl, "key": lkey})

	# Wire straight-up 1..36 number spots
	for num in range(1, 37):
		var node := _model.find_child("Choice_num_%d" % num, true, false) as Node3D
		if node != null:
			var spot_id := "num:%d" % num
			_spot_nodes[spot_id] = node
			_attach_choice_proxy(node, Vector3(0.062, 0.008, 0.090), "", str(num), func(_p): _toggle_spot(spot_id))
			var lbl := _make_felt_label(str(num), 20, 0.0010, 6.5)
			node.add_child(lbl)

func _attach_choice_proxy(target: Node3D, box_size: Vector3, key: String, literal: String, cb: Callable) -> InteractProxy:
	var proxy := InteractProxy.attach(target, box_size, key, cb, literal)
	proxy.set("proxy_kind", "choice")
	proxy.set_meta("proxy_kind", "choice")
	return proxy

func _make_felt_label(txt: String, fsize: int, psize: float, vis_end: float) -> Label3D:
	var l := Label3D.new()
	l.font = UiFonts.main_font()
	l.font_size = fsize
	l.pixel_size = psize
	l.text = txt
	l.modulate = Color("#FFFDF7")
	l.outline_size = 0
	l.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	l.visibility_range_end = vis_end
	l.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
	l.position = Vector3(0.0, 0.006, 0.0)
	return l

func _toggle_spot(spot_id: String) -> void:
	var next_spots: Array[String] = _selected_spots.duplicate()
	var idx := next_spots.find(spot_id)
	if idx >= 0:
		next_spots.remove_at(idx)
	else:
		if next_spots.size() >= 8:
			next_spots.pop_front()
		next_spots.append(spot_id)
	var payload: Variant = null
	if next_spots.size() == 1:
		payload = next_spots[0]
	elif next_spots.size() > 1:
		payload = next_spots
	_request_choice(payload)

func _request_choice(val: Variant) -> void:
	Audio.play_sfx("key_click")
	if _machine != null and _machine.has_method("request_choice"):
		_machine.call("request_choice", val)
	else:
		Net.request_set_choice(_machine_id, val)

func get_default_choice() -> Variant:
	return null

func needs_choice() -> bool:
	return true

func has_valid_choice(choice: Variant) -> bool:
	if typeof(choice) == TYPE_STRING:
		return not str(choice).is_empty()
	if typeof(choice) == TYPE_ARRAY:
		return not (choice as Array).is_empty()
	if typeof(choice) == TYPE_DICTIONARY:
		return not (choice as Dictionary).is_empty()
	return false

func get_bet_button_key() -> String:
	return "btn.spin"

func apply_choice_visual(choice: Variant) -> void:
	_selected_spots.clear()
	if typeof(choice) == TYPE_STRING and not str(choice).is_empty():
		_selected_spots.append(str(choice))
	elif typeof(choice) == TYPE_ARRAY:
		for v in choice:
			var s := str(v)
			if not s.is_empty():
				_selected_spots.append(s)
	elif typeof(choice) == TYPE_DICTIONARY:
		for k in choice.keys():
			_selected_spots.append(str(k))

	# Clear old chip markers
	for k in _spot_chips.keys():
		var chip: Node = _spot_chips[k]
		if is_instance_valid(chip):
			chip.queue_free()
	_spot_chips.clear()

	# Spawn lightweight flat-shaded gold poker chip marker on each selected spot
	for spot_id in _selected_spots:
		var node: Node3D = _spot_nodes.get(spot_id, null)
		if node == null:
			continue
		var mi := MeshInstance3D.new()
		var cyl := CylinderMesh.new()
		cyl.top_radius = 0.026
		cyl.bottom_radius = 0.026
		cyl.height = 0.014
		cyl.radial_segments = 10
		mi.mesh = cyl
		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color("#FACC15")
		mat.emission_enabled = true
		mat.emission = Color("#FACC15")
		mat.emission_energy_multiplier = 0.45
		mat.roughness = 0.4
		mi.material_override = mat
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.visibility_range_end = 12.0
		mi.position = Vector3(0.0, 0.014, 0.0)
		node.add_child(mi)
		_spot_chips[spot_id] = mi

func on_round_start(round_data: Dictionary) -> void:
	_animating = true
	_anim_t = 0.0
	_target_pocket = int(round_data.get("pocket_index", 0))
	_target_number = int(round_data.get("number", 0))
	_start_rotor_y = _rotor.rotation.y if _rotor != null else 0.0
	_target_rotor_y = _start_rotor_y + TAU * 3.5
	_start_ball_y = _ball_pivot.rotation.y if _ball_pivot != null else 0.0
	# Ball orbits opposite direction then locks into exact pocket angle on rotor
	var pocket_ang := RouletteLogic.pocket_local_angle(_target_pocket)
	var final_world_ang := _target_rotor_y + pocket_ang
	_target_ball_y = final_world_ang - TAU * 6.0
	if _dolly != null:
		_dolly.position = _dolly_home

func on_round_step(_step_data: Dictionary) -> void:
	pass

func on_round_end(end_data: Dictionary) -> void:
	_animating = false
	_target_pocket = int(end_data.get("pocket_index", _target_pocket))
	_target_number = int(end_data.get("number", _target_number))
	if _rotor != null:
		_rotor.rotation.y = _target_rotor_y
	if _ball_pivot != null:
		_ball_pivot.rotation.y = _target_rotor_y + RouletteLogic.pocket_local_angle(_target_pocket)
	if _ball != null:
		_ball.position = Vector3(0.275, 0.0, 0.0)
	# Move glass dolly onto winning number spot
	if _dolly != null:
		var win_key := "num:%d" % _target_number
		var spot: Node3D = _spot_nodes.get(win_key, null)
		if spot != null:
			_dolly.position = spot.position + Vector3(0.0, 0.01, 0.0)

func tick(delta: float, is_active: bool, dist_to_player: float) -> void:
	if not _animating:
		if not is_active and dist_to_player > 16.0:
			return
		if _rotor != null:
			_rotor.rotation.y += delta * 0.22
		return

	_anim_t += delta
	var u := clampf(_anim_t / _spin_dur, 0.0, 1.0)
	var ease_u := 1.0 - pow(1.0 - u, 3.0)
	if _rotor != null:
		_rotor.rotation.y = lerpf(_start_rotor_y, _target_rotor_y, ease_u)
	if _ball_pivot != null:
		_ball_pivot.rotation.y = lerpf(_start_ball_y, _target_ball_y, ease_u)
	if _ball != null:
		# Outer track (0.37) for first 55%, then drop across deflectors to pocket (0.275) with tiny bounce
		var rad := 0.37
		var by := 0.035
		if u > 0.55:
			var du := clampf((u - 0.55) / 0.35, 0.0, 1.0)
			rad = lerpf(0.37, 0.275, du)
			by = lerpf(0.035, 0.0, du) + absf(sin(du * PI * 3.0)) * 0.018 * (1.0 - du)
		_ball.position = Vector3(rad, by, 0.0)

func refresh_language() -> void:
	for entry in _spot_labels:
		var lbl: Label3D = entry["lbl"]
		if is_instance_valid(lbl):
			lbl.text = tr(str(entry["key"]))
