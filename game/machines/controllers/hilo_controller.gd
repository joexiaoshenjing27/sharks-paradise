class_name HiLoController
extends Node

const TRACK_WIDTH: float = 1.08

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 2

var _track: Node3D
var _low_bar: MeshInstance3D
var _high_bar: MeshInstance3D
var _slider_disc: Node3D
var _disc_lbl: Label3D
var _result_marker: Node3D
var _result_lbl: Label3D
var _screen_lbl: Label3D
var _low_btn: Node3D
var _high_btn: Node3D
var _low_btn_lbl: Label3D
var _high_btn_lbl: Label3D

var _low_mat: StandardMaterial3D
var _high_mat: StandardMaterial3D

var _dial: int = HiLoLogic.DEFAULT_DIAL
var _side: String = "high"

var _animating: bool = false
var _anim_t: float = 0.0
var _roll_dur: float = 1.48
var _target_roll: float = 50.0
var _last_won: bool = false

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num

	_track = _model.find_child("SliderTrack", true, false) as Node3D
	_low_bar = _model.find_child("LowBar", true, false) as MeshInstance3D
	_high_bar = _model.find_child("HighBar", true, false) as MeshInstance3D
	_slider_disc = _model.find_child("SliderDisc", true, false) as Node3D
	_result_marker = _model.find_child("ResultMarker", true, false) as Node3D

	_low_mat = _make_bar_mat(Color("#EF4444"))
	_high_mat = _make_bar_mat(Color("#22C55E"))
	if _low_bar != null:
		_low_bar.material_override = _low_mat
		_low_bar.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if _high_bar != null:
		_high_bar.material_override = _high_mat
		_high_bar.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	# Draggable 3D SliderDisc (proxy_kind = "drag_slider"; click resets to 50:50)
	if _slider_disc != null:
		var pd := InteractProxy.attach(_slider_disc, Vector3(0.14, 0.12, 0.16), "hilo.drag_disc", func(_p): _set_dial_and_side(HiLoLogic.DEFAULT_DIAL, _side))
		pd.set("proxy_kind", "drag_slider")
		pd.set_meta("proxy_kind", "drag_slider")
		pd.set_meta("slider_controller", self)
		_disc_lbl = Label3D.new()
		_disc_lbl.font = UiFonts.main_font()
		_disc_lbl.font_size = 36
		_disc_lbl.pixel_size = 0.0018
		_disc_lbl.text = "50"
		_disc_lbl.modulate = Color("#FACC15")
		_disc_lbl.outline_size = 0
		_disc_lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_disc_lbl.visibility_range_end = 6.5
		_disc_lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		_disc_lbl.position = Vector3(0.0, 0.028, 0.0)
		_slider_disc.add_child(_disc_lbl)

	# Nudge end-caps (-5% / +5%)
	var n_down := _model.find_child("NudgeDown", true, false) as Node3D
	if n_down != null:
		var pnd := InteractProxy.attach(n_down, Vector3(0.10, 0.10, 0.12), "hilo.nudge_down", func(_p): _set_dial_and_side(_dial - 5, _side))
		pnd.set("proxy_kind", "choice")
		pnd.set_meta("proxy_kind", "choice")
		var dl := _make_small_lbl("-5")
		n_down.add_child(dl)

	var n_up := _model.find_child("NudgeUp", true, false) as Node3D
	if n_up != null:
		var pnu := InteractProxy.attach(n_up, Vector3(0.10, 0.10, 0.12), "hilo.nudge_up", func(_p): _set_dial_and_side(_dial + 5, _side))
		pnu.set("proxy_kind", "choice")
		pnu.set_meta("proxy_kind", "choice")
		var ul := _make_small_lbl("+5")
		n_up.add_child(ul)

	# Result marker numeric badge
	if _result_marker != null:
		_result_lbl = Label3D.new()
		_result_lbl.font = UiFonts.main_font()
		_result_lbl.font_size = 32
		_result_lbl.pixel_size = 0.0020
		_result_lbl.text = ""
		_result_lbl.modulate = Color("#38BDF8")
		_result_lbl.outline_size = 0
		_result_lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_result_lbl.visibility_range_end = 12.0
		_result_lbl.position = Vector3(0.0, 0.09, 0.0)
		_result_marker.add_child(_result_lbl)

	# Front rail Choice_low / Choice_high buttons
	_low_btn = _model.find_child("Choice_low", true, false) as Node3D
	if _low_btn != null:
		var pl := InteractProxy.attach(_low_btn, Vector3(0.54, 0.10, 0.18), "hilo.low", func(_p): _set_dial_and_side(_dial, "low"))
		pl.set("proxy_kind", "choice")
		pl.set_meta("proxy_kind", "choice")
		_low_btn_lbl = _make_small_lbl(tr("hilo.low"))
		_low_btn_lbl.position = Vector3(0.0, 0.036, 0.0)
		_low_btn.add_child(_low_btn_lbl)

	_high_btn = _model.find_child("Choice_high", true, false) as Node3D
	if _high_btn != null:
		var ph := InteractProxy.attach(_high_btn, Vector3(0.54, 0.10, 0.18), "hilo.high", func(_p): _set_dial_and_side(_dial, "high"))
		ph.set("proxy_kind", "choice")
		ph.set_meta("proxy_kind", "choice")
		_high_btn_lbl = _make_small_lbl(tr("hilo.high"))
		_high_btn_lbl.position = Vector3(0.0, 0.036, 0.0)
		_high_btn.add_child(_high_btn_lbl)

	# Upper telemetry screen
	var sa := _model.find_child("ScreenAnchor", true, false) as Node3D
	if sa != null:
		_screen_lbl = Label3D.new()
		_screen_lbl.font = UiFonts.main_font()
		_screen_lbl.font_size = 34
		_screen_lbl.pixel_size = 0.0022
		_screen_lbl.modulate = Color("#F8FAFC")
		_screen_lbl.outline_size = 0
		_screen_lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_screen_lbl.visibility_range_end = 12.0
		sa.add_child(_screen_lbl)

	apply_choice_visual(get_default_choice())

func _make_bar_mat(col: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.emission_enabled = true
	m.emission = col
	m.emission_energy_multiplier = 0.75
	m.roughness = 0.45
	return m

func _make_small_lbl(txt: String) -> Label3D:
	var l := Label3D.new()
	l.font = UiFonts.main_font()
	l.font_size = 26
	l.pixel_size = 0.0014
	l.text = txt
	l.modulate = Color("#FFFDF7")
	l.outline_size = 0
	l.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	l.visibility_range_end = 6.5
	l.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
	l.position = Vector3(0.0, 0.025, 0.0)
	return l

func set_slider_from_world_x(world_hit_pos: Vector3) -> void:
	if _track == null:
		return
	var local_pos := _track.to_local(world_hit_pos)
	var ratio := clampf((local_pos.x / TRACK_WIDTH) + 0.5, 0.05, 0.95)
	var new_dial := HiLoLogic.clamp_dial(int(round(ratio * 100.0)))
	if new_dial == _dial:
		return
	_set_dial_and_side(new_dial, _side)

func _set_dial_and_side(new_dial: int, new_side: String) -> void:
	var clamped := HiLoLogic.clamp_dial(new_dial)
	var s := "low" if new_side == "low" else "high"
	Audio.play_sfx("key_click")
	var payload := {"dial": clamped, "side": s}
	if _machine != null and _machine.has_method("request_choice"):
		_machine.call("request_choice", payload)
	else:
		Net.request_set_choice(_machine_id, payload)

func get_default_choice() -> Variant:
	return {"dial": HiLoLogic.DEFAULT_DIAL, "side": "high"}

func needs_choice() -> bool:
	return false

func has_valid_choice(choice: Variant) -> bool:
	if typeof(choice) == TYPE_DICTIONARY:
		var d := int(choice.get("dial", 50))
		var s := str(choice.get("side", "high"))
		return d >= HiLoLogic.MIN_DIAL and d <= HiLoLogic.MAX_DIAL and (s == "low" or s == "high")
	return true

func get_bet_button_key() -> String:
	return "btn.start"

func apply_choice_visual(choice: Variant) -> void:
	if typeof(choice) == TYPE_DICTIONARY:
		_dial = HiLoLogic.clamp_dial(choice.get("dial", HiLoLogic.DEFAULT_DIAL))
		_side = "low" if str(choice.get("side", "high")) == "low" else "high"
	else:
		_dial = HiLoLogic.DEFAULT_DIAL
		_side = "high"

	var frac := float(_dial) / 100.0
	var disc_x := (frac - 0.5) * TRACK_WIDTH
	if _slider_disc != null:
		_slider_disc.position.x = disc_x
	if _disc_lbl != null:
		_disc_lbl.text = str(_dial)

	# Scale LowBar (left half base width 0.54) and HighBar (right half base width 0.54)
	var low_w := maxf(0.02, frac * TRACK_WIDTH)
	var high_w := maxf(0.02, (1.0 - frac) * TRACK_WIDTH)
	if _low_bar != null:
		_low_bar.scale.x = low_w / 0.54
		_low_bar.position.x = -TRACK_WIDTH * 0.5 + low_w * 0.5
	if _high_bar != null:
		_high_bar.scale.x = high_w / 0.54
		_high_bar.position.x = TRACK_WIDTH * 0.5 - high_w * 0.5

	var win_col := Color("#22C55E")
	var lose_col := Color("#EF4444")
	if _low_mat != null:
		var lc := win_col if _side == "low" else lose_col
		_low_mat.albedo_color = lc
		_low_mat.emission = lc
	if _high_mat != null:
		var hc := win_col if _side == "high" else lose_col
		_high_mat.albedo_color = hc
		_high_mat.emission = hc

	if _low_btn != null:
		_low_btn.scale = Vector3(1.06, 1.35, 1.06) if _side == "low" else Vector3.ONE
	if _high_btn != null:
		_high_btn.scale = Vector3(1.06, 1.35, 1.06) if _side == "high" else Vector3.ONE

	_update_screen_text()

func _update_screen_text() -> void:
	if _screen_lbl == null:
		return
	var odds := HiLoLogic.get_odds(_dial)
	var low_mark := "> " if _side == "low" else ""
	var high_mark := "> " if _side == "high" else ""
	_screen_lbl.text = "%d%% : %d%%\n%s%s < %d (%.2fx)   %s%s > %d (%.2fx)" % [
		int(odds["low_chance"]), int(odds["high_chance"]),
		low_mark, tr("hilo.low"), _dial, float(odds["low_mult"]),
		high_mark, tr("hilo.high"), _dial, float(odds["high_mult"]),
	]

func on_round_start(round_data: Dictionary) -> void:
	_animating = true
	_anim_t = 0.0
	_target_roll = float(round_data.get("roll", 50.0))
	_last_won = bool(round_data.get("won", false))
	if _result_lbl != null:
		_result_lbl.modulate = Color("#38BDF8")

func on_round_step(_step_data: Dictionary) -> void:
	pass

func on_round_end(end_data: Dictionary) -> void:
	_animating = false
	_target_roll = float(end_data.get("roll", _target_roll))
	_last_won = bool(end_data.get("won", _last_won))
	if _result_marker != null:
		_result_marker.position.x = (_target_roll / 100.0 - 0.5) * TRACK_WIDTH
	if _result_lbl != null:
		_result_lbl.text = "%.2f" % _target_roll
		_result_lbl.modulate = Color("#4ADE80") if _last_won else Color("#EF4444")

func tick(delta: float, is_active: bool, dist_to_player: float) -> void:
	if not _animating:
		if not is_active and dist_to_player > 16.0:
			return
		return
	_anim_t += delta
	var u := clampf(_anim_t / _roll_dur, 0.0, 1.0)
	var damped := sin(u * PI * 5.0) * (1.0 - u) * 35.0
	var cur_val := clampf(lerpf(50.0, _target_roll, 1.0 - pow(1.0 - u, 3.0)) + damped, 0.0, 99.99)
	if _result_marker != null:
		_result_marker.position.x = (cur_val / 100.0 - 0.5) * TRACK_WIDTH
	if _result_lbl != null:
		_result_lbl.text = "%.1f" % cur_val

func refresh_language() -> void:
	if _low_btn_lbl != null:
		_low_btn_lbl.text = tr("hilo.low")
	if _high_btn_lbl != null:
		_high_btn_lbl.text = tr("hilo.high")
	_update_screen_text()
