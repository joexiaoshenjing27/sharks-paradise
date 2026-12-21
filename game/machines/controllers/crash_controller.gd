class_name CrashController
extends Node

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 2

var _rocket: Node3D
var _rocket_home: Vector3 = Vector3(-0.44, 1.06, 0.05)
var _flame: Node3D
var _eject_btn: Node3D
var _eject_lbl: Label3D
var _mult_lbl: Label3D
var _status_lbl: Label3D

var _flying: bool = false
var _elapsed: float = 0.0
var _crash_point: float = 1.0
var _crash_time: float = 0.0
var _crashed: bool = false
var _timeout_sent: bool = false

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num

	_rocket = _model.find_child("Rocket", true, false) as Node3D
	if _rocket != null:
		_rocket_home = _rocket.position
	_flame = _model.find_child("ThrusterFlame", true, false) as Node3D
	if _flame != null:
		_flame.visible = false

	_eject_btn = _model.find_child("Action_eject", true, false) as Node3D
	if _eject_btn != null:
		var proxy := InteractProxy.attach(_eject_btn, Vector3(0.36, 0.16, 0.36), "btn.eject", func(_p): _send_eject())
		proxy.set("proxy_kind", "action")
		proxy.set_meta("proxy_kind", "action")
		_eject_lbl = Label3D.new()
		_eject_lbl.font = UiFonts.main_font()
		_eject_lbl.font_size = 28
		_eject_lbl.pixel_size = 0.0014
		_eject_lbl.text = tr("btn.eject")
		_eject_lbl.modulate = Color("#FFFDF7")
		_eject_lbl.outline_size = 0
		_eject_lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_eject_lbl.visibility_range_end = 6.5
		_eject_lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		_eject_lbl.position = Vector3(0.0, 0.105, 0.0)
		_eject_btn.add_child(_eject_lbl)

	var telem := _model.find_child("TelemetryAnchor", true, false) as Node3D
	if telem != null:
		_mult_lbl = Label3D.new()
		_mult_lbl.font = UiFonts.main_font()
		_mult_lbl.font_size = 72
		_mult_lbl.pixel_size = 0.0030
		_mult_lbl.text = "1.00x"
		_mult_lbl.modulate = Color("#38BDF8")
		_mult_lbl.outline_size = 0
		_mult_lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_mult_lbl.visibility_range_end = 12.0
		_mult_lbl.position = Vector3(0.0, 0.08, 0.02)
		telem.add_child(_mult_lbl)

		_status_lbl = Label3D.new()
		_status_lbl.font = UiFonts.main_font()
		_status_lbl.font_size = 30
		_status_lbl.pixel_size = 0.0020
		_status_lbl.text = tr("crash.ready")
		_status_lbl.modulate = Color("#94A3B8")
		_status_lbl.outline_size = 0
		_status_lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_status_lbl.visibility_range_end = 12.0
		_status_lbl.position = Vector3(0.0, -0.18, 0.02)
		telem.add_child(_status_lbl)

func _send_eject() -> void:
	if not _flying:
		return
	var live_mult := CrashLogic.multiplier_at_time(_elapsed)
	Audio.play_sfx("btn_press")
	if _machine != null and _machine.has_method("request_action"):
		_machine.call("request_action", {"action": "eject", "elapsed": _elapsed, "live_mult": live_mult})
	else:
		Net.request_round_action(_machine_id, "eject")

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
	_elapsed = 0.0
	_crashed = false
	_timeout_sent = false
	_crash_point = float(round_data.get("crash_point", 2.0))
	_crash_time = float(round_data.get("crash_time", CrashLogic.time_for_multiplier(_crash_point)))
	_flying = not bool(round_data.get("instant_crash", false))
	if _rocket != null:
		_rocket.visible = true
		_rocket.position = _rocket_home
		_rocket.rotation = Vector3.ZERO
	if _flame != null:
		_flame.visible = _flying
	if _mult_lbl != null:
		_mult_lbl.text = "1.00x"
		_mult_lbl.modulate = Color("#4ADE80")
	if _status_lbl != null:
		_status_lbl.text = tr("crash.flying")
		_status_lbl.modulate = Color("#FACC15")

func on_round_step(step_data: Dictionary) -> void:
	if str(step_data.get("action", "")) == "eject":
		_flying = false
		if _flame != null:
			_flame.visible = false

func on_round_end(end_data: Dictionary) -> void:
	_flying = false
	_timeout_sent = true
	_crashed = bool(end_data.get("crashed", false))
	if _flame != null:
		_flame.visible = false
	if _crashed:
		if _rocket != null:
			_rocket.visible = false
		if _mult_lbl != null:
			_mult_lbl.text = "%.2fx" % float(end_data.get("crash_point", _crash_point))
			_mult_lbl.modulate = Color("#EF4444")
		if _status_lbl != null:
			_status_lbl.text = tr("crash.crashed")
			_status_lbl.modulate = Color("#EF4444")
	else:
		var cm := float(end_data.get("mult", 1.0))
		if _mult_lbl != null:
			_mult_lbl.text = "%.2fx" % cm
			_mult_lbl.modulate = Color("#4ADE80")
		if _status_lbl != null:
			_status_lbl.text = tr("crash.ejected")
			_status_lbl.modulate = Color("#4ADE80")

func tick(delta: float, is_active: bool, dist_to_player: float) -> void:
	if not _flying:
		if is_active and not _timeout_sent and _crash_time > 0.0:
			_elapsed += delta
			if _elapsed >= _crash_time:
				_timeout_sent = true
				if _machine != null and _machine.has_method("request_action"):
					_machine.call("request_action", {"action": "crash_timeout"})
		if not is_active and dist_to_player > 16.0:
			return
		return

	_elapsed += delta
	var live_mult := CrashLogic.multiplier_at_time(_elapsed)
	if _mult_lbl != null:
		_mult_lbl.text = "%.2fx" % live_mult
	if _rocket != null:
		var climb := clampf(log(maxf(1.0, live_mult)) / log(12.0), 0.0, 1.0)
		_rocket.position = _rocket_home + Vector3(sin(_elapsed * 32.0) * 0.006, climb * 0.92, 0.0)
	if _flame != null:
		var fscale := 0.85 + absf(sin(_elapsed * 45.0)) * 0.45
		_flame.scale = Vector3(1.0, fscale, 1.0)

	if _elapsed >= _crash_time and not _timeout_sent:
		_timeout_sent = true
		_flying = false
		if _machine != null and _machine.has_method("request_action"):
			_machine.call("request_action", {"action": "crash_timeout"})

func refresh_language() -> void:
	if _eject_lbl != null:
		_eject_lbl.text = tr("btn.eject")
	if _status_lbl != null and not _flying:
		_status_lbl.text = tr("crash.crashed") if _crashed else tr("crash.ready")
