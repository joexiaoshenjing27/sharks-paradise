class_name MoneyWheelController
extends Node

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 2

var _rotor: Node3D
var _clapper: Node3D
var _handle: Node3D
var _bulb_ring: MeshInstance3D
var _bulb_mat: StandardMaterial3D
var _choice_nodes: Dictionary = {}
var _choice_labels: Dictionary = {}

var _animating: bool = false
var _anim_t: float = 0.0
var _spin_dur: float = 4.2
var _start_z: float = 0.0
var _target_z: float = 0.0
var _last_peg_idx: int = -1
var _clapper_angle: float = 0.0
var _clapper_vel: float = 0.0
var _handle_pull_t: float = 0.0
var _flash_t: float = 0.0

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num

	_rotor = _model.find_child("WheelRotor", true, false) as Node3D
	_clapper = _model.find_child("ClapperPivot", true, false) as Node3D
	_handle = _model.find_child("PullHandle", true, false) as Node3D
	_bulb_ring = _model.find_child("BulbRing", true, false) as MeshInstance3D

	if _bulb_ring != null:
		_bulb_mat = StandardMaterial3D.new()
		_bulb_mat.albedo_color = Color("#FEF08A")
		_bulb_mat.emission_enabled = true
		_bulb_mat.emission = Color("#FACC15")
		_bulb_mat.emission_energy_multiplier = 1.4
		_bulb_ring.material_override = _bulb_mat
		_bulb_ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	# Label all 24 wedges with their multiplier (2x / 3x / 5x / 12x)
	if _rotor != null:
		var step := TAU / float(MoneyWheelLogic.COLOR_ORDER.size())
		for i in range(MoneyWheelLogic.COLOR_ORDER.size()):
			var seg := MoneyWheelLogic.get_segment(i)
			var ang := -(float(i) + 0.5) * step
			var lbl := Label3D.new()
			lbl.font = UiFonts.main_font()
			lbl.font_size = 34
			lbl.pixel_size = 0.0022
			lbl.text = "%dx" % int(seg["mult"])
			lbl.modulate = Color("#0F172A") if str(seg["id"]) == "gold" else Color("#F8FAFC")
			lbl.outline_size = 0
			lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			lbl.visibility_range_end = 12.0
			lbl.position = Vector3(cos(ang) * 0.56, sin(ang) * 0.56, 0.055)
			lbl.rotation = Vector3(0.0, 0.0, ang)
			_rotor.add_child(lbl)

	# Wire pull handle
	if _handle != null:
		var ph := InteractProxy.attach(_handle, Vector3(0.32, 0.65, 0.32), "btn.spin", func(_p): _trigger_handle_spin(), "", Vector3(0.0, 0.25, 0.0))
		ph.set("proxy_kind", "action")
		ph.set_meta("proxy_kind", "action")

	# Wire 4 color choice pads
	for spec in [
		["Choice_green", "green", "mw.green", "2x"],
		["Choice_blue", "blue", "mw.blue", "3x"],
		["Choice_purple", "purple", "mw.purple", "5x"],
		["Choice_gold", "gold", "mw.gold", "12x"],
	]:
		var btn := _model.find_child(str(spec[0]), true, false) as Node3D
		if btn != null:
			var cid: String = str(spec[1])
			var lkey: String = str(spec[2])
			var mtxt: String = str(spec[3])
			_choice_nodes[cid] = btn
			var proxy := InteractProxy.attach(btn, Vector3(0.34, 0.10, 0.22), lkey, func(_p): _pick_color(cid))
			proxy.set("proxy_kind", "choice")
			proxy.set_meta("proxy_kind", "choice")
			var lbl := Label3D.new()
			lbl.font = UiFonts.main_font()
			lbl.font_size = 24
			lbl.pixel_size = 0.0014
			lbl.text = "%s\n%s" % [tr(lkey), mtxt]
			lbl.modulate = Color("#0F172A") if cid == "gold" else Color("#FFFDF7")
			lbl.outline_size = 0
			lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			lbl.visibility_range_end = 6.5
			lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
			lbl.position = Vector3(0.0, 0.036, 0.0)
			btn.add_child(lbl)
			_choice_labels[cid] = {"lbl": lbl, "key": lkey, "mult": mtxt}

func _pick_color(cid: String) -> void:
	Audio.play_sfx("key_click")
	if _machine != null and _machine.has_method("request_choice"):
		_machine.call("request_choice", cid)
	else:
		Net.request_set_choice(_machine_id, cid)

func _trigger_handle_spin() -> void:
	if _animating or (_machine != null and str(_machine.get("round_state")) != "IDLE"):
		return
	_handle_pull_t = 0.35
	Audio.play_sfx("btn_press")
	if _machine != null and _machine.has_method("request_bet"):
		_machine.call("request_bet")
	else:
		Net.request_press_bet(_machine_id)

func get_default_choice() -> Variant:
	return null

func needs_choice() -> bool:
	return true

func has_valid_choice(choice: Variant) -> bool:
	return str(choice) in ["green", "blue", "purple", "gold"]

func get_bet_button_key() -> String:
	return "btn.spin"

func apply_choice_visual(choice: Variant) -> void:
	var sel := str(choice) if choice != null else ""
	for cid in _choice_nodes.keys():
		var n: Node3D = _choice_nodes[cid]
		if n != null:
			n.scale = Vector3(1.08, 1.38, 1.08) if cid == sel else Vector3.ONE

func on_round_start(round_data: Dictionary) -> void:
	_animating = true
	_anim_t = 0.0
	_handle_pull_t = 0.35
	_flash_t = 0.0
	var seg_idx := int(round_data.get("segment_index", 0))
	_start_z = _rotor.rotation.z if _rotor != null else 0.0
	var base_target := MoneyWheelLogic.target_wheel_z_for_segment(seg_idx)
	var delta_mod := fposmod(base_target - fposmod(_start_z, TAU), TAU)
	_target_z = _start_z + TAU * 5.0 + delta_mod
	_last_peg_idx = -1

func on_round_step(_step_data: Dictionary) -> void:
	pass

func on_round_end(end_data: Dictionary) -> void:
	_animating = false
	var seg_idx := int(end_data.get("segment_index", 0))
	if _rotor != null:
		_rotor.rotation.z = MoneyWheelLogic.target_wheel_z_for_segment(seg_idx)
	if _bulb_mat != null:
		_bulb_mat.emission = Color("#4ADE80") if bool(end_data.get("won", false)) else Color("#EF4444")
	_flash_t = 1.6

func tick(delta: float, is_active: bool, dist_to_player: float) -> void:
	if _handle != null:
		if _handle_pull_t > 0.0:
			_handle_pull_t = maxf(0.0, _handle_pull_t - delta)
			_handle.rotation.x = sin((_handle_pull_t / 0.35) * PI) * 0.72
		else:
			_handle.rotation.x = 0.0

	if _clapper != null:
		var spring_acc := -220.0 * _clapper_angle - 18.0 * _clapper_vel
		_clapper_vel += spring_acc * delta
		_clapper_angle += _clapper_vel * delta
		_clapper.rotation.z = clampf(_clapper_angle, -0.70, 0.25)

	if _flash_t > 0.0 and _bulb_mat != null:
		_flash_t = maxf(0.0, _flash_t - delta)
		_bulb_mat.emission_energy_multiplier = 1.2 + absf(sin(_flash_t * 14.0)) * 1.4

	if not _animating:
		if not is_active and dist_to_player > 16.0:
			return
		return

	_anim_t += delta
	var u := clampf(_anim_t / _spin_dur, 0.0, 1.0)
	var ease_u := 1.0 - pow(1.0 - u, 3.4)
	var settle := sin(clampf((u - 0.85) / 0.15, 0.0, 1.0) * PI) * 0.035 if u > 0.85 else 0.0
	if _rotor != null:
		_rotor.rotation.z = lerpf(_start_z, _target_z, ease_u) + settle
		var peg_idx := int(floor(_rotor.rotation.z / (TAU / 24.0)))
		if peg_idx != _last_peg_idx:
			_last_peg_idx = peg_idx
			_clapper_angle = -0.58
			_clapper_vel = -2.0
			if dist_to_player < 12.0:
				Audio.play_sfx("tick", 0.08)

func refresh_language() -> void:
	for cid in _choice_labels.keys():
		var entry: Dictionary = _choice_labels[cid]
		var lbl: Label3D = entry["lbl"]
		if is_instance_valid(lbl):
			lbl.text = "%s\n%s" % [tr(str(entry["key"])), str(entry["mult"])]
