class_name BetKeypad
extends Node3D

var machine_id: String = ""
var min_bet: int = 50
var max_bet: int = 1000
var saved_bet: int = 50

var _draft_str: String = ""
var _draft_timer: float = 0.0
var _typing_active: bool = false
var _status_msg: String = ""
var _status_timer: float = 0.0
var _status_is_err: bool = false

var _limits_lbl: Label3D
var _amount_lbl: Label3D
var _draft_lbl: Label3D
var _status_lbl: Label3D
var _preset_labels: Dictionary = {}

func _ready() -> void:
	var sc: PackedScene = load("res://assets/models/keypad.glb")
	if sc == null:
		return
	var model := sc.instantiate()
	add_child(model)
	ColliderUtil.add_cylinder_collider(self, 0.14, 0.86, Vector3(0.0, 0.43, 0.0), ColliderUtil.PROP_LAYER, "KeypadPedestalCol")

	var head := model.find_child("Head", true, false)
	if head == null:
		return
	_configure_perf(model)
	var fnt := UiFonts.main_font()

	# In glTF Y-up space, Head's face normal is +Y and "up" along the tilted panel is -Z.
	# Rotating Label3D by -90 deg around X aligns its front (+Z) with +Y and its up (+Y) with -Z.
	# 4x3 numpad keys (key AABB y in [-0.018, +0.018])
	for lbl in ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "000"]:
		var kn := head.find_child("Key_" + lbl, true, false) as Node3D
		if kn == null:
			continue
		var l3d := Label3D.new()
		l3d.text = lbl
		l3d.font = fnt
		l3d.font_size = 44 if lbl != "000" else 30
		l3d.pixel_size = 0.0012
		l3d.modulate = Color("#FFFFFF") if lbl == "C" else Color("#1A1412")
		l3d.outline_size = 0
		l3d.double_sided = true
		l3d.render_priority = 1
		l3d.visibility_range_end = 8.5
		l3d.position = Vector3(0.0, 0.026, 0.0)
		l3d.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		kn.add_child(l3d)
		if kn is GeometryInstance3D:
			(kn as GeometryInstance3D).visibility_range_end = 12.0
			(kn as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var key_token: String = str(lbl)
		var kp_proxy := InteractProxy.attach(kn, Vector3(0.084, 0.045, 0.082), "", func(_p): _on_num_key(kn, key_token), key_token)
		kp_proxy.set_front_facing(Vector3(0.0, 1.0, 0.0), 0.1)

	# 4x1 amber preset keys (key AABB y in [-0.019, +0.019])
	var presets := [
		["Preset_MIN", "keypad.min", "min"],
		["Preset_QTR", "keypad.quarter", "quarter"],
		["Preset_HALF", "keypad.half", "half"],
		["Preset_ALL", "keypad.all_in", "all_in"],
	]
	for item in presets:
		var pn := head.find_child(item[0], true, false) as Node3D
		if pn == null:
			continue
		var l3d := Label3D.new()
		l3d.text = tr(item[1])
		l3d.font = fnt
		l3d.font_size = 32
		l3d.pixel_size = 0.0012
		l3d.modulate = Color("#1A1412")
		l3d.outline_size = 0
		l3d.double_sided = true
		l3d.render_priority = 1
		l3d.visibility_range_end = 8.5
		l3d.position = Vector3(0.0, 0.027, 0.0)
		l3d.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		pn.add_child(l3d)
		if pn is GeometryInstance3D:
			(pn as GeometryInstance3D).visibility_range_end = 12.0
			(pn as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_preset_labels[item[1]] = l3d
		var pkind: String = item[2]
		var pr_proxy := InteractProxy.attach(pn, Vector3(0.102, 0.048, 0.082), item[1], func(_p): _on_preset_key(pn, pkind))
		pr_proxy.set_front_facing(Vector3(0.0, 1.0, 0.0), 0.1)

	# Center CRT screen (ScreenAnchor is +0.004m above CasingMesh max Y; +0.006m local Y = +0.010m proud)
	var sa := head.find_child("ScreenAnchor", true, false) as Node3D
	if sa != null:
		_limits_lbl = Label3D.new()
		_limits_lbl.font = fnt
		_limits_lbl.font_size = 22
		_limits_lbl.pixel_size = 0.0011
		_limits_lbl.modulate = Color("#FFFFFF")
		_limits_lbl.outline_size = 0
		_limits_lbl.double_sided = true
		_limits_lbl.render_priority = 1
		_limits_lbl.visibility_range_end = 12.0
		_limits_lbl.position = Vector3(0.0, 0.006, -0.118)
		_limits_lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		sa.add_child(_limits_lbl)

		_amount_lbl = Label3D.new()
		_amount_lbl.font = fnt
		_amount_lbl.font_size = 64
		_amount_lbl.pixel_size = 0.00125
		_amount_lbl.modulate = Color("#FF3B47")
		_amount_lbl.outline_size = 0
		_amount_lbl.double_sided = true
		_amount_lbl.render_priority = 1
		_amount_lbl.visibility_range_end = 12.0
		_amount_lbl.position = Vector3(0.0, 0.006, -0.012)
		_amount_lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		sa.add_child(_amount_lbl)

		_draft_lbl = Label3D.new()
		_draft_lbl.font = fnt
		_draft_lbl.font_size = 22
		_draft_lbl.pixel_size = 0.0011
		_draft_lbl.modulate = Color("#FFD23F")
		_draft_lbl.outline_size = 0
		_draft_lbl.double_sided = true
		_draft_lbl.render_priority = 1
		_draft_lbl.visibility_range_end = 10.0
		_draft_lbl.position = Vector3(0.0, 0.006, 0.075)
		_draft_lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		sa.add_child(_draft_lbl)

		_status_lbl = Label3D.new()
		_status_lbl.font = fnt
		_status_lbl.font_size = 20
		_status_lbl.pixel_size = 0.00105
		_status_lbl.outline_size = 0
		_status_lbl.double_sided = true
		_status_lbl.render_priority = 1
		_status_lbl.visibility_range_end = 10.0
		_status_lbl.position = Vector3(0.0, 0.006, 0.132)
		_status_lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		sa.add_child(_status_lbl)

	I18n.locale_changed.connect(func(_l): _retranslate())
	_refresh_screen()

func _configure_perf(node: Node) -> void:
	if node is GeometryInstance3D:
		var gi := node as GeometryInstance3D
		gi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		gi.visibility_range_end = 18.0
	for c in node.get_children():
		_configure_perf(c)

func _process(delta: float) -> void:
	if _typing_active:
		_draft_timer -= delta
		if _draft_timer <= 0.0:
			_typing_active = false
			if not _draft_str.is_empty():
				var typed_val := int(_draft_str)
				_draft_str = ""
				if typed_val > 0 and typed_val != saved_bet:
					var bank_val: int = int(GameState.bank)
					var eff_min: int = bank_val if (bank_val > 0 and bank_val < min_bet) else min_bet
					Net.request_set_bet(machine_id, clampi(typed_val, eff_min, max_bet))
			_refresh_screen()
	if _status_timer > 0.0:
		_status_timer -= delta
		if _status_timer <= 0.0:
			_status_msg = ""
			_refresh_screen()

func _animate_key(node: Node3D) -> void:
	Audio.play_sfx("key_click")
	var base_y := node.position.y
	var tw := create_tween()
	tw.tween_property(node, "position:y", base_y - 0.008, 0.045)
	tw.tween_property(node, "position:y", base_y, 0.075)

func _on_num_key(node: Node3D, tok: String) -> void:
	_animate_key(node)
	var max_digits := int(Config.KEYPAD["max_digits"])
	if tok == "C":
		_typing_active = true
		_draft_str = ""
		_draft_timer = float(Config.KEYPAD["draft_timeout_sec"])
		_refresh_screen()
		return
	# Start a fresh entry on first digit press after idle/preset, so typing replaces the old bet
	if not _typing_active:
		_typing_active = true
		_draft_str = ""
	if tok == "000":
		if not _draft_str.is_empty():
			_draft_str = (_draft_str + "000").left(max_digits)
		else:
			_draft_str = "0"
	else:
		if _draft_str == "0" or _draft_str.is_empty():
			_draft_str = tok
		else:
			_draft_str = (_draft_str + tok).left(max_digits)
	_draft_timer = float(Config.KEYPAD["draft_timeout_sec"])

	var typed_val := int(_draft_str)
	var bank_val: int = int(GameState.bank)
	var eff_min: int = bank_val if (bank_val > 0 and bank_val < min_bet) else min_bet
	if typed_val > max_bet:
		typed_val = max_bet
		_draft_str = str(max_bet)
		saved_bet = max_bet
		show_message(tr("keypad.set_max"), false, 2.0)
		Net.request_set_bet(machine_id, max_bet)
	elif typed_val >= eff_min:
		saved_bet = typed_val
		Net.request_set_bet(machine_id, typed_val)
	_refresh_screen()

func _on_preset_key(node: Node3D, kind: String) -> void:
	_animate_key(node)
	_typing_active = false
	_draft_str = ""
	_draft_timer = 0.0
	var bank_val: int = int(GameState.bank)
	var low_bank: bool = bank_val > 0 and bank_val < min_bet
	var eff_min: int = bank_val if low_bank else min_bet
	var amt: int = eff_min
	match kind:
		"min": amt = eff_min
		"quarter": amt = maxi(eff_min, int(floor(float(bank_val) * 0.25)))
		"half": amt = maxi(eff_min, int(floor(float(bank_val) * 0.50)))
		"all_in": amt = bank_val if low_bank else clampi(bank_val, min_bet, max_bet)
	Net.request_set_bet(machine_id, amt)

func type_draft_digit(digits: String) -> void:
	_typing_active = true
	_draft_str = digits.left(int(Config.KEYPAD["max_digits"]))
	_draft_timer = float(Config.KEYPAD["draft_timeout_sec"])
	_refresh_screen()

func confirm_draft() -> bool:
	if _draft_str.is_empty():
		_typing_active = false
		_draft_timer = 0.0
		_refresh_screen()
		return false
	var amt := int(_draft_str)
	_typing_active = false
	_draft_str = ""
	_draft_timer = 0.0
	Net.request_set_bet(machine_id, amt)
	_refresh_screen()
	return true

func has_draft() -> bool:
	return _typing_active and not _draft_str.is_empty()

func set_saved_bet(amount: int, clamp_note: String = "") -> void:
	saved_bet = amount
	# Only exit active typing if the authoritative update came from another source/preset/clamp
	if _typing_active and not _draft_str.is_empty() and int(_draft_str) != amount:
		_typing_active = false
		_draft_str = ""
		_draft_timer = 0.0
	if clamp_note == "min":
		show_message(tr("keypad.set_min"), false, 2.0)
	elif clamp_note == "max":
		show_message(tr("keypad.set_max"), false, 2.0)
	_refresh_screen()

func set_limits(new_min: int, new_max: int) -> void:
	min_bet = maxi(10, new_min)
	max_bet = maxi(min_bet, new_max)
	_refresh_screen()

func set_modifiers(effective_max: int, taser_active: bool, golden_chip_active: bool) -> void:
	max_bet = maxi(min_bet, effective_max)
	if golden_chip_active:
		show_message(tr("keypad.golden_chip"), false, 6.0)
	elif taser_active:
		show_message(tr("keypad.taser_boost"), false, 4.0)
	_refresh_screen()

func show_message(msg: String, is_err: bool = false, dur: float = 2.2) -> void:
	_status_msg = msg
	_status_is_err = is_err
	_status_timer = dur
	_refresh_screen()

func _retranslate() -> void:
	for k in _preset_labels.keys():
		(_preset_labels[k] as Label3D).text = tr(k)
	_refresh_screen()

func _refresh_screen() -> void:
	if _limits_lbl != null:
		_limits_lbl.text = "%s: %s\n%s: %s" % [tr("keypad.min"), MoneyFmt.format_full(min_bet), tr("keypad.max"), MoneyFmt.format_full(max_bet)]
	if _amount_lbl != null:
		if _typing_active:
			var disp_val := int(_draft_str) if not _draft_str.is_empty() else 0
			_amount_lbl.text = MoneyFmt.format_full(disp_val)
		else:
			_amount_lbl.text = MoneyFmt.format_full(saved_bet)
	if _draft_lbl != null:
		_draft_lbl.visible = false
	if _status_lbl != null:
		if not _status_msg.is_empty():
			_status_lbl.text = _status_msg
			_status_lbl.modulate = Color("#FF4D4D") if _status_is_err else Color("#3EE06B")
		else:
			_status_lbl.text = tr("keypad.ready")
			_status_lbl.modulate = Color("#3EE06B")
