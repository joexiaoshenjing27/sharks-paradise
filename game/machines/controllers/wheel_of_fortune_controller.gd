class_name WheelOfFortuneController
extends Node

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 1

var _rotor: Node3D
var _clapper: Node3D
var _handle: Node3D
var _bulb_ring: MeshInstance3D
var _display_lbl: Label3D
var _legend_lbl: Label3D

var _animating: bool = false
var _anim_t: float = 0.0
var _spin_dur: float = 4.2
var _start_z: float = 0.0
var _target_z: float = 0.0
var _last_peg_idx: int = -1
var _clapper_angle: float = 0.0
var _clapper_vel: float = 0.0
var _handle_pull_t: float = 0.0
var _result_flash_t: float = 0.0
var _bulb_mat: StandardMaterial3D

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
		_bulb_mat.albedo_color = Color("#FFF7CC")
		_bulb_mat.emission_enabled = true
		_bulb_mat.emission = Color("#FACC15")
		_bulb_mat.emission_energy_multiplier = 1.4
		_bulb_ring.material_override = _bulb_mat
		_bulb_ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	# Attach multiplier labels directly onto the 24 wedges of WheelRotor
	if _rotor != null:
		var step := TAU / float(WheelOfFortuneLogic.WOF_SEGMENTS.size())
		for i in range(WheelOfFortuneLogic.WOF_SEGMENTS.size()):
			var seg: Dictionary = WheelOfFortuneLogic.WOF_SEGMENTS[i]
			var ang := -(float(i) + 0.5) * step
			var lbl := Label3D.new()
			lbl.font = UiFonts.main_font()
			lbl.font_size = 34
			lbl.pixel_size = 0.0022
			lbl.text = str(seg["id"])
			lbl.modulate = Color(str(seg["text"]))
			lbl.outline_size = 0
			lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			lbl.visibility_range_end = 12.0
			lbl.position = Vector3(cos(ang) * 0.54, sin(ang) * 0.54, 0.055)
			lbl.rotation = Vector3(0.0, 0.0, ang)
			_rotor.add_child(lbl)

	# Wire tactile pull handle to start spin
	if _handle != null:
		var proxy := InteractProxy.attach(_handle, Vector3(0.32, 0.65, 0.32), "btn.spin", func(_p): _trigger_handle_spin(), "", Vector3(0.0, 0.25, 0.0))
		proxy.set("proxy_kind", "action")
		proxy.set_meta("proxy_kind", "action")

	# Legend & Live Multiplier Display plaques
	var leg_anchor := _model.find_child("LegendAnchor", true, false) as Node3D
	if leg_anchor != null:
		_legend_lbl = Label3D.new()
		_legend_lbl.font = UiFonts.main_font()
		_legend_lbl.font_size = 24
		_legend_lbl.pixel_size = 0.0020
		_legend_lbl.modulate = Color("#F8FAFC")
		_legend_lbl.outline_size = 0
		_legend_lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_legend_lbl.visibility_range_end = 12.0
		_legend_lbl.text = "0x  0.1x  0.5x  1.5x  2x  4x  8x"
		leg_anchor.add_child(_legend_lbl)

	var disp_anchor := _model.find_child("DisplayAnchor", true, false) as Node3D
	if disp_anchor != null:
		_display_lbl = Label3D.new()
		_display_lbl.font = UiFonts.main_font()
		_display_lbl.font_size = 38
		_display_lbl.pixel_size = 0.0026
		_display_lbl.modulate = Color("#FACC15")
		_display_lbl.outline_size = 0
		_display_lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_display_lbl.visibility_range_end = 12.0
		_display_lbl.text = tr("wof.direct_hint")
		disp_anchor.add_child(_display_lbl)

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
	_handle_pull_t = 0.35
	_result_flash_t = 0.0
	var seg_idx := int(round_data.get("segment_index", 0))
	_start_z = _rotor.rotation.z if _rotor != null else 0.0
	var base_target := WheelOfFortuneLogic.target_wheel_z_for_segment(seg_idx)
	var cur_mod := fposmod(_start_z, TAU)
	var delta_mod := fposmod(base_target - cur_mod, TAU)
	_target_z = _start_z + TAU * 5.0 + delta_mod
	_last_peg_idx = -1
	if _display_lbl != null:
		_display_lbl.text = "..."
		_display_lbl.modulate = Color("#FACC15")

func on_round_step(_step_data: Dictionary) -> void:
	pass

func on_round_end(end_data: Dictionary) -> void:
	_animating = false
	var seg_idx := int(end_data.get("segment_index", 0))
	var mult := float(end_data.get("mult", 0.0))
	if _rotor != null:
		_rotor.rotation.z = WheelOfFortuneLogic.target_wheel_z_for_segment(seg_idx)
	if _display_lbl != null:
		_display_lbl.text = "%sx" % str(mult)
		if mult >= 1.5:
			_display_lbl.modulate = Color("#FACC15")
		elif mult > 0.0:
			_display_lbl.modulate = Color("#38BDF8")
		else:
			_display_lbl.modulate = Color("#EF4444")
	if _bulb_mat != null:
		_bulb_mat.emission = Color("#FACC15") if mult >= 1.5 else (Color("#38BDF8") if mult > 0.0 else Color("#EF4444"))
	_result_flash_t = 1.6

func tick(delta: float, is_active: bool, dist_to_player: float) -> void:
	# Pull handle spring-back
	if _handle != null:
		if _handle_pull_t > 0.0:
			_handle_pull_t = maxf(0.0, _handle_pull_t - delta)
			var u := _handle_pull_t / 0.35
			_handle.rotation.x = sin(u * PI) * 0.72
		else:
			_handle.rotation.x = 0.0

	# Spring-physics clapper
	if _clapper != null:
		var spring_acc := -220.0 * _clapper_angle - 18.0 * _clapper_vel
		_clapper_vel += spring_acc * delta
		_clapper_angle += _clapper_vel * delta
		_clapper.rotation.z = clampf(_clapper_angle, -0.70, 0.25)

	if _result_flash_t > 0.0 and _bulb_mat != null:
		_result_flash_t = maxf(0.0, _result_flash_t - delta)
		_bulb_mat.emission_energy_multiplier = 1.2 + absf(sin(_result_flash_t * 14.0)) * 1.4

	if not _animating:
		if not is_active and dist_to_player > 16.0:
			return
		return

	_anim_t += delta
	var u := clampf(_anim_t / _spin_dur, 0.0, 1.0)
	var ease_u := 1.0 - pow(1.0 - u, 3.4)
	# Subtle damped rock-back at end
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
	if _display_lbl != null and not _animating:
		_display_lbl.text = tr("wof.direct_hint")
