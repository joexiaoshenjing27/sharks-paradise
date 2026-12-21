class_name GameHUD
extends CanvasLayer

var _root: Control
var _fps_lbl: Label
var _tickets_lbl: Label
var _challenge_btn: Label
var _challenge_detail: Label
var _day_lbl: Label
var _bank_lbl: Label
var _quota_lbl: Label
var _players_box: VBoxContainer
var _timer_lbl: Label
var _ready_lbl: Label
var _toast_lbl: Label
var _toast_timer: float = 0.0
var _hover_box: HBoxContainer
var _hover_name: Label
var _hover_key: Label
var _charge_box: VBoxContainer
var _charge_bar: ProgressBar
var _charge_lbl: Label
var _conn_lbl: Label
var _footer_lbl: Label
var _gear_btn: Button
var _hotbar_box: HBoxContainer
var _punishment_overlay: PunishmentOverlay

var _modals: Dictionary = {}
var _active_modal: String = ""
var _scoreboard_panel: PanelContainer
var _scoreboard_rows: VBoxContainer
var _debug_panel: PanelContainer
var _debug_lbl: Label
var _debug_visible: bool = false

# Dynamic refs inside modals
var _coop_name_edit: LineEdit
var _coop_code_edit: LineEdit
var _coop_status_lbl: Label
var _coop_room_lbl: Label
var _coop_copy_btn: Button
var _phone_title_lbl: Label
var _phone_desc_lbl: Label
var _phone_accept_btn: Button
var _summary_title_lbl: Label
var _summary_meta_lbl: Label
var _summary_rows: VBoxContainer
var _summary_next_btn: Button
var _saves_rows: VBoxContainer
var _saves_note_lbl: Label

func _ready() -> void:
	layer = 10
	_root = Control.new()
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.theme = ThemeBuilder.get_theme()
	add_child(_root)

	_build_hud_corners()
	_build_center_crosshair()
	_build_modals()
	_build_scoreboard()
	_build_debug_overlay()
	_build_punishment_overlay()

	GameState.state_changed.connect(_refresh_all)
	GameState.phase_changed.connect(_on_phase_changed)
	I18n.locale_changed.connect(_on_locale_changed)
	if Net.has_signal("status_changed"):
		Net.status_changed.connect(_on_net_status)
	if Net.has_signal("ready_state_changed"):
		Net.ready_state_changed.connect(_on_ready_state)
	if Net.has_signal("host_left"):
		Net.host_left.connect(func(): open_modal("host_left"))

	_refresh_all()
	_apply_saved_quality()
	if GameState.phase == "summary":
		open_modal("summary")
	elif GameState.phase == "punishment":
		if _punishment_overlay != null:
			_punishment_overlay.show_punishment(GameState.last_summary)
		else:
			open_modal("summary")

func _apply_saved_quality() -> void:
	var cfg := ConfigFile.new()
	if cfg.load("user://settings.cfg") == OK:
		GameState.quality_preset = str(cfg.get_value("video", "quality", "medium"))
	apply_quality(GameState.quality_preset)

func apply_quality(preset: String) -> void:
	GameState.quality_preset = preset
	var vp := get_viewport()
	if vp != null:
		match preset:
			"low":
				vp.scaling_3d_scale = 0.67
			"high":
				vp.scaling_3d_scale = 1.0
			_:
				vp.scaling_3d_scale = 0.85
	var sun := get_tree().current_scene.find_child("Sun", true, false) if get_tree().current_scene else null
	if sun is DirectionalLight3D:
		(sun as DirectionalLight3D).shadow_enabled = (preset != "low")
	var cfg := ConfigFile.new()
	cfg.load("user://settings.cfg")
	cfg.set_value("video", "quality", preset)
	cfg.save("user://settings.cfg")

func is_menu_open() -> bool:
	return not _active_modal.is_empty()

func open_modal(mname: String) -> void:
	close_modal()
	if not _modals.has(mname):
		return
	_active_modal = mname
	_modals[mname].visible = true
	GameState.ui_modal_open = true
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)
	_refresh_modal_contents(mname)

func close_modal() -> void:
	for k in _modals.keys():
		_modals[k].visible = false
	_active_modal = ""
	GameState.ui_modal_open = false

func show_toast(msg: String, duration: float = 2.4) -> void:
	_toast_lbl.text = msg
	_toast_lbl.visible = true
	_toast_timer = duration

func set_hover(target_name: String, can_interact: bool) -> void:
	if can_interact and not target_name.is_empty() and not is_menu_open():
		_hover_name.text = target_name
		_hover_key.text = "E " + tr("hud.interact")
		_hover_box.visible = true
	else:
		_hover_box.visible = false

func set_throw_charge(ratio: float, charging: bool) -> void:
	if _charge_box == null:
		return
	_charge_box.visible = charging and not is_menu_open()
	if _charge_box.visible:
		var pct := int(round(clampf(ratio, 0.0, 1.0) * 100.0))
		_charge_bar.value = float(pct)
		_charge_lbl.text = "%s %d%%" % [tr("hud.throw_charge"), pct]
		var col := ThemeBuilder.COL_GREEN if ratio < 0.5 else (ThemeBuilder.COL_YELLOW if ratio < 0.85 else ThemeBuilder.COL_RED)
		_charge_bar.modulate = col

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		var k := event as InputEventKey
		if k.keycode == KEY_ESCAPE:
			if _active_modal == "summary" or _active_modal == "host_left":
				return
			if is_menu_open():
				close_modal()
				Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
			else:
				open_modal("pause")
			get_viewport().set_input_as_handled()
		elif k.keycode == KEY_F3:
			_debug_visible = not _debug_visible
			_debug_panel.visible = _debug_visible
			get_viewport().set_input_as_handled()
		elif is_menu_open():
			# Block all other gameplay keys (including P) while any modal is open
			get_viewport().set_input_as_handled()

func _process(delta: float) -> void:
	_fps_lbl.text = "%d FPS" % Engine.get_frames_per_second()
	if _toast_timer > 0.0:
		_toast_timer -= delta
		if _toast_timer <= 0.0:
			_toast_lbl.visible = false

	# Casino countdown display
	if GameState.phase == "casino":
		_timer_lbl.visible = true
		var secs := maxi(0, int(ceil(GameState.timer_remaining)))
		_timer_lbl.text = "%02d:%02d" % [secs / 60, secs % 60]
		_timer_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_RED if secs <= 30 else Color.WHITE)
	else:
		_timer_lbl.visible = false

	# Tab scoreboard (only when no modal open)
	var show_tab := Input.is_key_pressed(KEY_TAB) and not is_menu_open()
	if _scoreboard_panel.visible != show_tab:
		_scoreboard_panel.visible = show_tab
		if show_tab:
			_refresh_scoreboard()

	if _debug_visible:
		_refresh_debug()

func _build_hud_corners() -> void:
	# TOP-LEFT: tiny FPS + yellow ticket pill + plain text Challenges / Upgrades
	var tl := VBoxContainer.new()
	tl.position = Vector2(24, 24)
	tl.add_theme_constant_override("separation", 8)
	tl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(tl)

	_fps_lbl = Label.new()
	_fps_lbl.add_theme_font_size_override("font_size", 13)
	_fps_lbl.modulate = Color(1, 1, 1, 0.72)
	tl.add_child(_fps_lbl)

	var ticket_panel := PanelContainer.new()
	ticket_panel.add_theme_stylebox_override("panel", ThemeBuilder.make_box(Color(0.08, 0.06, 0.12, 0.70), ThemeBuilder.COL_YELLOW, 2, 10, 6))
	ticket_panel.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	ticket_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tl.add_child(ticket_panel)
	_tickets_lbl = Label.new()
	_tickets_lbl.add_theme_font_size_override("font_size", 22)
	_tickets_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_YELLOW)
	ticket_panel.add_child(_tickets_lbl)

	_challenge_btn = Label.new()
	_challenge_btn.add_theme_font_size_override("font_size", 18)
	tl.add_child(_challenge_btn)

	_challenge_detail = Label.new()
	_challenge_detail.add_theme_font_size_override("font_size", 15)
	_challenge_detail.modulate = Color(0.95, 0.92, 0.75, 0.92)
	_challenge_detail.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_challenge_detail.custom_minimum_size = Vector2(280, 0)
	tl.add_child(_challenge_detail)

	var upg := Label.new()
	upg.name = "UpgradesLbl"
	upg.add_theme_font_size_override("font_size", 18)
	upg.modulate = Color(1, 1, 1, 0.75)
	tl.add_child(upg)

	# TOP-RIGHT: Day + big green Bank + red / Quota + Player cards
	var tr_box := VBoxContainer.new()
	tr_box.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tr_box.offset_left = -360
	tr_box.offset_top = 24
	tr_box.offset_right = -24
	tr_box.offset_bottom = 360
	tr_box.alignment = BoxContainer.ALIGNMENT_BEGIN
	tr_box.add_theme_constant_override("separation", 4)
	tr_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(tr_box)

	_day_lbl = Label.new()
	_day_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_day_lbl.add_theme_font_size_override("font_size", 18)
	tr_box.add_child(_day_lbl)

	_bank_lbl = Label.new()
	_bank_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_bank_lbl.add_theme_font_size_override("font_size", 46)
	_bank_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_GREEN)
	_bank_lbl.add_theme_constant_override("outline_size", 8)
	tr_box.add_child(_bank_lbl)

	_quota_lbl = Label.new()
	_quota_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_quota_lbl.add_theme_font_size_override("font_size", 24)
	_quota_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_RED)
	tr_box.add_child(_quota_lbl)

	_players_box = VBoxContainer.new()
	_players_box.add_theme_constant_override("separation", 6)
	_players_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tr_box.add_child(_players_box)

	# TOP-CENTER: Casino Timer + Group Ready + Toast
	var tc := VBoxContainer.new()
	tc.set_anchors_preset(Control.PRESET_CENTER_TOP)
	tc.offset_left = -240
	tc.offset_top = 20
	tc.offset_right = 240
	tc.offset_bottom = 180
	tc.alignment = BoxContainer.ALIGNMENT_BEGIN
	tc.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(tc)

	_timer_lbl = Label.new()
	_timer_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_timer_lbl.add_theme_font_size_override("font_size", 42)
	_timer_lbl.add_theme_constant_override("outline_size", 8)
	_timer_lbl.visible = false
	tc.add_child(_timer_lbl)

	_ready_lbl = Label.new()
	_ready_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_ready_lbl.add_theme_font_size_override("font_size", 22)
	_ready_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_YELLOW)
	_ready_lbl.visible = false
	tc.add_child(_ready_lbl)

	_toast_lbl = Label.new()
	_toast_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_toast_lbl.add_theme_font_size_override("font_size", 22)
	_toast_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_YELLOW)
	_toast_lbl.visible = false
	tc.add_child(_toast_lbl)

	# BOTTOM-LEFT: Mic icon + connection status
	var bl := HBoxContainer.new()
	bl.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	bl.offset_left = 24
	bl.offset_top = -54
	bl.offset_right = 340
	bl.offset_bottom = -24
	bl.add_theme_constant_override("separation", 10)
	bl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(bl)

	var mic := Label.new()
	mic.text = "O"
	mic.add_theme_font_size_override("font_size", 18)
	mic.add_theme_color_override("font_color", ThemeBuilder.COL_GREEN)
	bl.add_child(mic)

	_conn_lbl = Label.new()
	_conn_lbl.add_theme_font_size_override("font_size", 16)
	bl.add_child(_conn_lbl)

	# BOTTOM-RIGHT: Compact key hints + Settings gear
	var br := HBoxContainer.new()
	br.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	br.offset_left = -360
	br.offset_top = -62
	br.offset_right = -24
	br.offset_bottom = -24
	br.alignment = BoxContainer.ALIGNMENT_END
	br.add_theme_constant_override("separation", 12)
	_root.add_child(br)

	var hint_lbl := Label.new()
	hint_lbl.name = "BottomHints"
	hint_lbl.add_theme_font_size_override("font_size", 15)
	hint_lbl.modulate = Color(1, 1, 1, 0.86)
	br.add_child(hint_lbl)

	_gear_btn = Button.new()
	_gear_btn.text = "="
	_gear_btn.custom_minimum_size = Vector2(38, 38)
	_gear_btn.pressed.connect(func(): open_modal("settings"))
	br.add_child(_gear_btn)

	# BOTTOM-CENTER: active items hotbar + tiny footer
	_hotbar_box = HBoxContainer.new()
	_hotbar_box.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	_hotbar_box.offset_left = -300
	_hotbar_box.offset_top = -84
	_hotbar_box.offset_right = 300
	_hotbar_box.offset_bottom = -42
	_hotbar_box.alignment = BoxContainer.ALIGNMENT_CENTER
	_hotbar_box.add_theme_constant_override("separation", 8)
	_hotbar_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_hotbar_box)

	_footer_lbl = Label.new()
	_footer_lbl.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	_footer_lbl.offset_left = -260
	_footer_lbl.offset_top = -34
	_footer_lbl.offset_right = 260
	_footer_lbl.offset_bottom = -12
	_footer_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_footer_lbl.add_theme_font_size_override("font_size", 13)
	_footer_lbl.modulate = Color(0.85, 0.85, 0.90, 0.62)
	_root.add_child(_footer_lbl)

func _build_center_crosshair() -> void:
	var dot := ColorRect.new()
	dot.color = Color.WHITE
	dot.custom_minimum_size = Vector2(6, 6)
	dot.set_anchors_preset(Control.PRESET_CENTER)
	dot.offset_left = -3
	dot.offset_top = -3
	dot.offset_right = 3
	dot.offset_bottom = 3
	dot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(dot)

	_hover_box = HBoxContainer.new()
	_hover_box.set_anchors_preset(Control.PRESET_CENTER)
	_hover_box.offset_left = 18
	_hover_box.offset_top = -18
	_hover_box.offset_right = 340
	_hover_box.offset_bottom = 26
	_hover_box.add_theme_constant_override("separation", 10)
	_hover_box.visible = false
	_hover_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_hover_box)

	_hover_name = Label.new()
	_hover_name.add_theme_font_size_override("font_size", 22)
	_hover_name.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_hover_box.add_child(_hover_name)

	var kp := PanelContainer.new()
	kp.add_theme_stylebox_override("panel", ThemeBuilder.make_box(Color(0.08, 0.06, 0.12, 0.85), Color.WHITE, 2, 8, 5))
	kp.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_hover_box.add_child(kp)
	_hover_key = Label.new()
	_hover_key.add_theme_font_size_override("font_size", 16)
	_hover_key.mouse_filter = Control.MOUSE_FILTER_IGNORE
	kp.add_child(_hover_key)

	_charge_box = VBoxContainer.new()
	_charge_box.set_anchors_preset(Control.PRESET_CENTER)
	_charge_box.offset_left = -90
	_charge_box.offset_top = 28
	_charge_box.offset_right = 90
	_charge_box.offset_bottom = 70
	_charge_box.add_theme_constant_override("separation", 4)
	_charge_box.visible = false
	_charge_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_charge_box)

	_charge_lbl = Label.new()
	_charge_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_charge_lbl.add_theme_font_size_override("font_size", 14)
	_charge_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_charge_box.add_child(_charge_lbl)

	_charge_bar = ProgressBar.new()
	_charge_bar.min_value = 0.0
	_charge_bar.max_value = 100.0
	_charge_bar.value = 0.0
	_charge_bar.show_percentage = false
	_charge_bar.custom_minimum_size = Vector2(180, 14)
	_charge_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_charge_box.add_child(_charge_bar)

func _make_centered_modal(mname: String, min_sz: Vector2) -> VBoxContainer:
	var wrap := CenterContainer.new()
	wrap.set_anchors_preset(Control.PRESET_FULL_RECT)
	wrap.visible = false
	_root.add_child(wrap)

	var panel := PanelContainer.new()
	panel.custom_minimum_size = min_sz
	wrap.add_child(panel)

	var vbox := VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 12)
	panel.add_child(vbox)

	_modals[mname] = wrap
	return vbox

func _build_modals() -> void:
	# 1. Pause Menu
	var p := _make_centered_modal("pause", Vector2(340, 300))
	var pt := Label.new()
	pt.text = tr("app.title")
	pt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	pt.add_theme_font_size_override("font_size", 32)
	p.add_child(pt)
	for pair in [
		["menu.resume", func(): close_modal(); Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)],
		["menu.saves", func(): open_modal("saves")],
		["menu.settings", func(): open_modal("settings")],
		["menu.coop", func(): open_modal("coop")],
		["feedback.btn", func(): open_modal("feedback")],
		["menu.back_to_menu", func(): close_modal(); Net.leave_room(); GameState.phase = "main_menu"; get_tree().change_scene_to_file("res://scenes/main_menu.tscn")],
	]:
		var b := Button.new()
		b.text = tr(pair[0])
		b.custom_minimum_size = Vector2(260, 48)
		b.pressed.connect(pair[1])
		p.add_child(b)

	# 2. Settings (4 tabs)
	var s := _make_centered_modal("settings", Vector2(480, 380))
	var st := Label.new()
	st.text = tr("settings.title")
	st.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	st.add_theme_font_size_override("font_size", 28)
	s.add_child(st)

	var tabs := TabContainer.new()
	tabs.custom_minimum_size = Vector2(440, 240)
	s.add_child(tabs)

	# Video tab
	var t_vid := VBoxContainer.new()
	t_vid.name = tr("settings.tab_video")
	t_vid.add_theme_constant_override("separation", 10)
	tabs.add_child(t_vid)
	var ql := Label.new(); ql.text = tr("settings.quality"); t_vid.add_child(ql)
	var qrow := HBoxContainer.new(); qrow.add_theme_constant_override("separation", 8); t_vid.add_child(qrow)
	for qpair in [["low", "settings.quality_low"], ["medium", "settings.quality_medium"], ["high", "settings.quality_high"]]:
		var qb := Button.new()
		qb.text = tr(qpair[1])
		qb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		qb.pressed.connect(func(): apply_quality(qpair[0]); show_toast(tr(qpair[1])))
		qrow.add_child(qb)

	# Audio tab
	var t_aud := VBoxContainer.new()
	t_aud.name = tr("settings.tab_audio")
	t_aud.add_theme_constant_override("separation", 10)
	tabs.add_child(t_aud)
	var vl := Label.new(); vl.text = tr("settings.volume"); t_aud.add_child(vl)
	var vs := HSlider.new(); vs.min_value = 0.0; vs.max_value = 1.0; vs.step = 0.05; vs.value = Audio.master_volume
	vs.value_changed.connect(func(v): Audio.set_master_volume(v))
	t_aud.add_child(vs)

	# Controls tab
	var t_ctl := VBoxContainer.new()
	t_ctl.name = tr("settings.tab_controls")
	t_ctl.add_theme_constant_override("separation", 10)
	tabs.add_child(t_ctl)
	var sl := Label.new(); sl.text = tr("settings.sensitivity"); t_ctl.add_child(sl)
	var ss := HSlider.new(); ss.min_value = 0.0008; ss.max_value = 0.006; ss.step = 0.0002; ss.value = 0.0024
	var inv := CheckBox.new(); inv.text = tr("settings.invert_y")
	ss.value_changed.connect(func(v): _save_player_ctrl(v, inv.button_pressed))
	inv.toggled.connect(func(b): _save_player_ctrl(ss.value, b))
	t_ctl.add_child(ss); t_ctl.add_child(inv)

	# Language tab
	var t_lang := VBoxContainer.new()
	t_lang.name = tr("settings.tab_language")
	t_lang.add_theme_constant_override("separation", 10)
	tabs.add_child(t_lang)
	var b_en := Button.new(); b_en.text = "English"; b_en.pressed.connect(func(): I18n.set_locale("en"))
	var b_zh := Button.new(); b_zh.text = "简体中文"; b_zh.pressed.connect(func(): I18n.set_locale("zh_CN"))
	t_lang.add_child(b_en); t_lang.add_child(b_zh)

	var s_close := Button.new()
	s_close.text = tr("settings.close")
	s_close.pressed.connect(func(): close_modal(); Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED))
	s.add_child(s_close)

	# 2b. Feedback Modal (AI Triage)
	var fb_modal := FeedbackModal.new()
	_root.add_child(fb_modal)
	fb_modal.closed.connect(func():
		close_modal()
		Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
	)
	_modals["feedback"] = fb_modal

	# 3. Co-op Menu
	var c := _make_centered_modal("coop", Vector2(440, 340))
	var ct := Label.new(); ct.text = tr("coop.title"); ct.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; ct.add_theme_font_size_override("font_size", 28); c.add_child(ct)
	_coop_name_edit = LineEdit.new(); _coop_name_edit.placeholder_text = tr("menu.player_name"); _coop_name_edit.text = GameState.local_player_name; c.add_child(_coop_name_edit)
	var b_host := Button.new(); b_host.text = tr("coop.create")
	b_host.pressed.connect(func():
		var nm := GameState.set_player_name_from_input(_coop_name_edit.text)
		_coop_name_edit.text = nm
		Net.host_room(nm)
	)
	c.add_child(b_host)
	var jrow := HBoxContainer.new(); jrow.add_theme_constant_override("separation", 8); c.add_child(jrow)
	_coop_code_edit = LineEdit.new(); _coop_code_edit.placeholder_text = tr("menu.room_code"); _coop_code_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL; jrow.add_child(_coop_code_edit)
	var b_join := Button.new(); b_join.text = tr("coop.join")
	b_join.pressed.connect(func():
		var nm := GameState.set_player_name_from_input(_coop_name_edit.text)
		_coop_name_edit.text = nm
		Net.join_room(_coop_code_edit.text.strip_edges().to_upper(), nm)
	)
	jrow.add_child(b_join)
	_coop_room_lbl = Label.new(); _coop_room_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; _coop_room_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_YELLOW); c.add_child(_coop_room_lbl)
	_coop_copy_btn = Button.new(); _coop_copy_btn.text = tr("coop.copy_code"); _coop_copy_btn.visible = false
	_coop_copy_btn.pressed.connect(func(): DisplayServer.clipboard_set(GameState.room_code); show_toast(tr("coop.copied")))
	c.add_child(_coop_copy_btn)
	_coop_status_lbl = Label.new(); _coop_status_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; c.add_child(_coop_status_lbl)
	if not OS.has_feature("web"):
		b_host.disabled = true; b_join.disabled = true
		_coop_status_lbl.text = tr("coop.web_only")
	var c_close := Button.new(); c_close.text = tr("settings.close"); c_close.pressed.connect(func(): close_modal(); Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)); c.add_child(c_close)

	# 4. Phone Modal
	var ph := _make_centered_modal("phone", Vector2(440, 300))
	var pht := Label.new(); pht.text = tr("phone.title"); pht.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; pht.add_theme_font_size_override("font_size", 28); ph.add_child(pht)
	_phone_title_lbl = Label.new(); _phone_title_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; _phone_title_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_YELLOW); ph.add_child(_phone_title_lbl)
	_phone_desc_lbl = Label.new(); _phone_desc_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; _phone_desc_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; ph.add_child(_phone_desc_lbl)
	_phone_accept_btn = Button.new(); _phone_accept_btn.text = tr("phone.accept")
	_phone_accept_btn.pressed.connect(func(): Net.request_lobby_action("answer_phone"); close_modal(); Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED))
	ph.add_child(_phone_accept_btn)
	var ph_reroll := Button.new(); ph_reroll.text = tr("phone.reroll")
	ph_reroll.pressed.connect(func():
		Net.request_lobby_action("reroll_challenge")
		_refresh_modal_contents("phone")
	)
	ph.add_child(ph_reroll)
	var ph_close := Button.new(); ph_close.text = tr("settings.close"); ph_close.pressed.connect(func(): close_modal(); Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)); ph.add_child(ph_close)

	# 5. Wardrobe Modal (10 colors, 11 hats, 7 outfits, 8 accessories)
	var w := _make_centered_modal("wardrobe", Vector2(640, 500))
	var wt := Label.new(); wt.text = tr("wardrobe.title"); wt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; wt.add_theme_font_size_override("font_size", 28); w.add_child(wt)

	var wcl := Label.new(); wcl.text = tr("wardrobe.color"); w.add_child(wcl)
	var crow := HBoxContainer.new(); crow.add_theme_constant_override("separation", 6); w.add_child(crow)
	for cdef in Config.COSMETIC_COLORS:
		var chex: String = str(cdef["hex"])
		var cname: String = str(cdef["name_key"])
		var cb := Button.new()
		cb.custom_minimum_size = Vector2(46, 34)
		cb.add_theme_stylebox_override("normal", ThemeBuilder.make_box(Color(chex), Color.WHITE, 2, 8, 4))
		cb.pressed.connect(func():
			GameState.local_color_hex = chex
			Net.send_appearance_update()
			show_toast(tr(cname))
		)
		crow.add_child(cb)

	var wtabs := TabContainer.new()
	wtabs.custom_minimum_size = Vector2(600, 250)
	w.add_child(wtabs)

	var t_hats := GridContainer.new(); t_hats.name = tr("wardrobe.hat"); t_hats.columns = 3; t_hats.add_theme_constant_override("h_separation", 8); t_hats.add_theme_constant_override("v_separation", 8); wtabs.add_child(t_hats)
	for hdef in Config.COSMETIC_HATS:
		var hid: String = str(hdef["id"])
		var hkey: String = str(hdef["name_key"])
		var hb := Button.new(); hb.text = tr(hkey); hb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		hb.pressed.connect(func(): GameState.local_hat = hid; Net.send_appearance_update(); show_toast(tr(hkey)))
		t_hats.add_child(hb)

	var t_out := GridContainer.new(); t_out.name = tr("wardrobe.outfit"); t_out.columns = 2; t_out.add_theme_constant_override("h_separation", 8); t_out.add_theme_constant_override("v_separation", 8); wtabs.add_child(t_out)
	for odef in Config.COSMETIC_OUTFITS:
		var oid: String = str(odef["id"])
		var okey: String = str(odef["name_key"])
		var ob := Button.new(); ob.text = tr(okey); ob.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		ob.pressed.connect(func(): GameState.local_outfit = oid; Net.send_appearance_update(); show_toast(tr(okey)))
		t_out.add_child(ob)

	var t_acc := GridContainer.new(); t_acc.name = tr("wardrobe.accessory"); t_acc.columns = 3; t_acc.add_theme_constant_override("h_separation", 8); t_acc.add_theme_constant_override("v_separation", 8); wtabs.add_child(t_acc)
	for adef in Config.COSMETIC_ACCESSORIES:
		var aid: String = str(adef["id"])
		var akey: String = str(adef["name_key"])
		var aslot: String = str(adef.get("slot", "face"))
		var ab := Button.new(); ab.text = tr(akey); ab.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		ab.pressed.connect(func():
			if aslot == "neck":
				GameState.local_neck_accessory = aid
			else:
				GameState.local_accessory = aid
			Net.send_appearance_update()
			show_toast(tr(akey))
		)
		t_acc.add_child(ab)

	var w_close := Button.new(); w_close.text = tr("settings.close"); w_close.pressed.connect(func(): close_modal(); Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)); w.add_child(w_close)

	# 6. Summary / Punishment Modal
	var sm := _make_centered_modal("summary", Vector2(580, 400))
	_summary_title_lbl = Label.new(); _summary_title_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; _summary_title_lbl.add_theme_font_size_override("font_size", 34); sm.add_child(_summary_title_lbl)
	_summary_meta_lbl = Label.new(); _summary_meta_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; sm.add_child(_summary_meta_lbl)
	_summary_rows = VBoxContainer.new(); _summary_rows.add_theme_constant_override("separation", 6); sm.add_child(_summary_rows)
	_summary_next_btn = Button.new(); _summary_next_btn.custom_minimum_size = Vector2(240, 48)
	_summary_next_btn.pressed.connect(func():
		var met := bool(GameState.last_summary.get("met", false))
		close_modal()
		if met:
			Net.request_lobby_action("next_day")
		else:
			Net.request_lobby_action("restart_run")
	)
	sm.add_child(_summary_next_btn)

	# 7. Host Left Modal
	var hl := _make_centered_modal("host_left", Vector2(420, 220))
	var hlt := Label.new(); hlt.text = tr("coop.host_left_title"); hlt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; hlt.add_theme_font_size_override("font_size", 28); hl.add_child(hlt)
	var b_solo := Button.new(); b_solo.text = tr("coop.continue_solo")
	b_solo.pressed.connect(func(): Net.continue_solo_from_snapshot(); close_modal(); Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED))
	hl.add_child(b_solo)
	var b_mm := Button.new(); b_mm.text = tr("menu.back_to_menu")
	b_mm.pressed.connect(func(): close_modal(); Net.leave_room(); GameState.phase = "main_menu"; get_tree().change_scene_to_file("res://scenes/main_menu.tscn"))
	hl.add_child(b_mm)

	# 8. Save / Load Slots Modal
	var sv := _make_centered_modal("saves", Vector2(580, 400))
	var svt := Label.new(); svt.text = tr("save.title"); svt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; svt.add_theme_font_size_override("font_size", 28); sv.add_child(svt)
	_saves_note_lbl = Label.new(); _saves_note_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; _saves_note_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_YELLOW); _saves_note_lbl.visible = false; sv.add_child(_saves_note_lbl)
	_saves_rows = VBoxContainer.new(); _saves_rows.add_theme_constant_override("separation", 10); sv.add_child(_saves_rows)
	var sv_close := Button.new(); sv_close.text = tr("settings.close"); sv_close.pressed.connect(func(): close_modal(); Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)); sv.add_child(sv_close)

func _build_scoreboard() -> void:
	_scoreboard_panel = PanelContainer.new()
	_scoreboard_panel.set_anchors_preset(Control.PRESET_CENTER)
	_scoreboard_panel.offset_left = -220
	_scoreboard_panel.offset_top = -150
	_scoreboard_panel.offset_right = 220
	_scoreboard_panel.offset_bottom = 150
	_scoreboard_panel.visible = false
	_root.add_child(_scoreboard_panel)
	var vb := VBoxContainer.new(); vb.add_theme_constant_override("separation", 8); _scoreboard_panel.add_child(vb)
	var title := Label.new(); title.text = tr("scoreboard.title"); title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; title.add_theme_font_size_override("font_size", 26); vb.add_child(title)
	_scoreboard_rows = VBoxContainer.new(); _scoreboard_rows.add_theme_constant_override("separation", 4); vb.add_child(_scoreboard_rows)

func _build_debug_overlay() -> void:
	_debug_panel = PanelContainer.new()
	_debug_panel.position = Vector2(24, 210)
	_debug_panel.custom_minimum_size = Vector2(300, 220)
	_debug_panel.visible = false
	_debug_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_debug_panel)
	_debug_lbl = Label.new()
	_debug_lbl.add_theme_font_size_override("font_size", 14)
	_debug_panel.add_child(_debug_lbl)

func _build_punishment_overlay() -> void:
	_punishment_overlay = PunishmentOverlay.new()
	_punishment_overlay.name = "PunishmentOverlay"
	add_child(_punishment_overlay)
	_punishment_overlay.retry_requested.connect(func():
		Net.request_lobby_action("restart_run")
	)
	_punishment_overlay.main_menu_requested.connect(func():
		Net.leave_room()
		GameState.phase = "main_menu"
		get_tree().change_scene_to_file("res://scenes/main_menu.tscn")
	)

func _save_player_ctrl(sens: float, inv_y: bool) -> void:
	var p := get_tree().current_scene.find_child("Player", true, false) if get_tree().current_scene else null
	if p != null and p.has_method("save_controls"):
		p.call("save_controls", sens, inv_y)

func _refresh_all() -> void:
	_tickets_lbl.text = "%d TKT" % GameState.tickets
	_challenge_btn.text = tr("hud.challenges")
	if GameState.phone_answered and GameState.challenge.has("title_key"):
		_challenge_detail.text = "%s: %s" % [tr(str(GameState.challenge["title_key"])), tr(str(GameState.challenge["desc_key"]))]
		_challenge_detail.visible = true
	else:
		_challenge_detail.visible = false
	var upg := _root.find_child("UpgradesLbl", true, false) as Label
	if upg != null:
		var upg_txt := tr("hud.upgrades")
		if GameState.item_manager != null:
			var pcounts: Dictionary = GameState.item_manager.get_passive_counts()
			if not pcounts.is_empty():
				var parts: Array[String] = []
				for pid in pcounts.keys():
					var def := ItemRegistry.get_item(str(pid))
					parts.append("%s ×%d" % [tr(str(def.get("name_key", pid))), int(pcounts[pid])])
				upg_txt += ": " + ", ".join(parts)
		upg.text = upg_txt

	var fc := Config.get_floor_config(GameState.floor_num)
	_day_lbl.text = "%s %d  ·  %s %d (%s)" % [tr("hud.day"), GameState.day, tr("hud.floor"), GameState.floor_num, tr(str(fc["name_key"]))]
	_bank_lbl.text = MoneyFmt.format_compact(GameState.bank)
	_quota_lbl.text = "/ %s" % MoneyFmt.format_compact(GameState.quota)

	# Refresh active item hotbar (keys 1-9)
	if _hotbar_box != null:
		for c in _hotbar_box.get_children():
			c.queue_free()
		if GameState.item_manager != null:
			var actives := GameState.item_manager.get_active_items()
			for i in range(mini(9, actives.size())):
				var it: Dictionary = actives[i]
				var def := ItemRegistry.get_item(str(it["id"]))
				var pill := PanelContainer.new()
				pill.add_theme_stylebox_override("panel", ThemeBuilder.make_box(Color(0.08, 0.06, 0.14, 0.82), Color(str(def.get("color_hex", "#FFD23F"))), 2, 8, 6))
				pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
				var il := Label.new()
				il.text = "[%d] %s" % [i + 1, tr(str(def.get("name_key", it["id"])))]
				il.add_theme_font_size_override("font_size", 14)
				il.mouse_filter = Control.MOUSE_FILTER_IGNORE
				pill.add_child(il)
				_hotbar_box.add_child(pill)

	# Player cards in top-right
	for c in _players_box.get_children():
		c.queue_free()
	for pid in GameState.player_stats.keys():
		var st: Dictionary = GameState.player_stats[pid]
		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel", ThemeBuilder.make_box(Color(0.06, 0.05, 0.10, 0.72), Color(1, 1, 1, 0.65), 1, 10, 6))
		card.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var hb := HBoxContainer.new(); hb.add_theme_constant_override("separation", 10); hb.mouse_filter = Control.MOUSE_FILTER_IGNORE; card.add_child(hb)
		var net_val := int(st.get("day_net", 0))
		var nl := Label.new()
		nl.text = MoneyFmt.format_signed(net_val)
		nl.add_theme_font_size_override("font_size", 16)
		nl.add_theme_color_override("font_color", ThemeBuilder.COL_GREEN if net_val >= 0 else ThemeBuilder.COL_RED)
		hb.add_child(nl)
		var nm := Label.new()
		nm.text = str(st.get("name", "Player"))
		nm.add_theme_font_size_override("font_size", 16)
		hb.add_child(nm)
		_players_box.add_child(card)

	var role_key := "hud.role_solo" if GameState.network_role == "solo" else ("hud.role_host" if GameState.network_role == "host" else "hud.role_guest")
	var pcount := maxi(1, GameState.players.size())
	var ping_ms: int = int(Net.get("ping_ms")) if Net.get("ping_ms") != null else 0
	_conn_lbl.text = "%s (%d/6)  %dms" % [tr(role_key), pcount, ping_ms]

	var code_txt := GameState.room_code if not GameState.room_code.is_empty() else "LOCAL"
	_footer_lbl.text = "%s  |  %s%s  %s" % [code_txt, GameState.local_player_name, tr("hud.lobby_suffix"), Config.VERSION]

	var bh := _root.find_child("BottomHints", true, false) as Label
	if bh != null:
		bh.text = "E %s   Tab %s   Esc %s" % [tr("hud.interact"), tr("scoreboard.title"), tr("menu.settings")]

func _refresh_modal_contents(mname: String) -> void:
	match mname:
		"phone":
			if GameState.challenge.has("title_key"):
				_phone_title_lbl.text = tr(str(GameState.challenge["title_key"]))
				_phone_desc_lbl.text = tr(str(GameState.challenge["desc_key"]))
			_phone_accept_btn.visible = not GameState.phone_answered
		"coop":
			if _coop_name_edit != null:
				_coop_name_edit.text = GameState.local_player_name
			if not GameState.room_code.is_empty():
				_coop_room_lbl.text = "%s: %s" % [tr("menu.room_code"), GameState.room_code]
				_coop_copy_btn.visible = true
			else:
				_coop_room_lbl.text = ""
				_coop_copy_btn.visible = false
		"saves":
			_refresh_saves_modal()
		"feedback":
			var fbm: Variant = _modals.get("feedback", null)
			if fbm != null and fbm.has_method("open_panel"):
				fbm.call("open_panel")
		"summary":
			var s: Dictionary = GameState.last_summary
			var met := bool(s.get("met", false))
			_summary_title_lbl.text = tr("summary.title_win") if met else tr("summary.title_lose")
			_summary_title_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_GREEN if met else ThemeBuilder.COL_RED)
			_summary_meta_lbl.text = "%s: %s   |   %s: +%d TKT" % [
				tr("summary.bank_change"),
				MoneyFmt.format_signed(int(s.get("bank_delta", 0))),
				tr("summary.tickets_earned"),
				int(s.get("total_tickets_awarded", 0)),
			]
			for c in _summary_rows.get_children():
				c.queue_free()
			var pstats: Dictionary = s.get("player_stats", {})
			var bw := str(s.get("biggest_winner_id", ""))
			var bl := str(s.get("biggest_loser_id", ""))
			for pid in pstats.keys():
				var st: Dictionary = pstats[pid]
				var badge := ""
				if pid == bw: badge = " [+] " + tr("summary.biggest_winner")
				elif pid == bl and pstats.size() > 1: badge = " [-] " + tr("summary.biggest_loser")
				var row := Label.new()
				row.text = "%s%s  |  %s:%d  %s:%s  %s:%s  %s:%s  (%s:%s)" % [
					str(st.get("name", "Player")), badge,
					tr("scoreboard.bets"), int(st.get("day_bets", 0)),
					tr("summary.wagered"), MoneyFmt.format_compact(int(st.get("day_wagered", 0))),
					tr("summary.won"), MoneyFmt.format_compact(int(st.get("day_won", 0))),
					tr("summary.net"), MoneyFmt.format_signed(int(st.get("day_net", 0))),
					tr("summary.run_net"), MoneyFmt.format_signed(int(st.get("run_net", 0))),
				]
				row.add_theme_font_size_override("font_size", 16)
				_summary_rows.add_child(row)
			_summary_next_btn.text = tr("summary.next_day") if met else tr("summary.retry")
			_summary_next_btn.disabled = not GameState.is_authority()

func _refresh_scoreboard() -> void:
	for c in _scoreboard_rows.get_children():
		c.queue_free()
	for pid in GameState.player_stats.keys():
		var st: Dictionary = GameState.player_stats[pid]
		var hb := HBoxContainer.new(); hb.add_theme_constant_override("separation", 16)
		var l1 := Label.new(); l1.text = str(st.get("name", "Player")); l1.size_flags_horizontal = Control.SIZE_EXPAND_FILL; hb.add_child(l1)
		var l2 := Label.new(); l2.text = "%s: %d" % [tr("scoreboard.bets"), int(st.get("day_bets", 0))]; hb.add_child(l2)
		var net_v := int(st.get("day_net", 0))
		var l3 := Label.new(); l3.text = MoneyFmt.format_signed(net_v); l3.add_theme_color_override("font_color", ThemeBuilder.COL_GREEN if net_v >= 0 else ThemeBuilder.COL_RED); hb.add_child(l3)
		_scoreboard_rows.add_child(hb)

func _refresh_debug() -> void:
	var dc := int(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
	var prims := int(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
	var snap_age: float = float(Net.get("last_snapshot_age_sec")) if Net.get("last_snapshot_age_sec") != null else 0.0
	var ping_ms: int = int(Net.get("ping_ms")) if Net.get("ping_ms") != null else 0
	_debug_lbl.text = "Role: %s  Phase: %s\nDay: %d  Seed: %s\nBank: $%d  Tickets: %d\nTimer: %.1fs  SnapAge: %.1fs\nPing: %dms  Hash: %s\nFPS: %d  DC: %d  Prims: %d" % [
		GameState.network_role, GameState.phase, GameState.day, GameState.day_seed,
		GameState.bank, GameState.tickets, GameState.timer_remaining, snap_age,
		ping_ms, GameState.get_checksum(), Engine.get_frames_per_second(), dc, prims,
	]

func _on_phase_changed(new_phase: String) -> void:
	_refresh_all()
	if new_phase == "summary":
		open_modal("summary")
	elif new_phase == "punishment":
		if _punishment_overlay != null:
			close_modal()
			_punishment_overlay.show_punishment(GameState.last_summary)
		else:
			open_modal("summary")

func _on_locale_changed(_loc: String) -> void:
	_refresh_all()
	if not _active_modal.is_empty():
		_refresh_modal_contents(_active_modal)

func _on_net_status(msg: String) -> void:
	if _coop_status_lbl != null:
		_coop_status_lbl.text = msg
	_refresh_all()
	if _active_modal == "coop":
		_refresh_modal_contents("coop")

func _on_ready_state(ready_count: int, total: int, countdown: float) -> void:
	if ready_count > 0:
		_ready_lbl.visible = true
		if countdown > 0.0:
			_ready_lbl.text = "%s %d/%d (%.0fs)" % [tr("hud.waiting_players"), ready_count, total, ceil(countdown)]
		else:
			_ready_lbl.text = "%s %d/%d" % [tr("hud.waiting_players"), ready_count, total]
	else:
		_ready_lbl.visible = false

func _refresh_saves_modal() -> void:
	if _saves_rows == null:
		return
	for c in _saves_rows.get_children():
		c.queue_free()
	var can_manage := GameState.is_authority()
	if _saves_note_lbl != null:
		_saves_note_lbl.visible = not can_manage
		_saves_note_lbl.text = tr("save.host_only")
	var slots := SaveManager.list_slots()
	for entry in slots:
		var sid: String = str(entry["slot_id"])
		var exists: bool = bool(entry["exists"])
		var hb := HBoxContainer.new()
		hb.add_theme_constant_override("separation", 8)
		var slot_title := tr("save.slot_auto") if sid == "auto" else ("%s %s" % [tr("save.slot_manual"), sid])
		var info_lbl := Label.new()
		info_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		info_lbl.add_theme_font_size_override("font_size", 15)
		if exists:
			var sm: Dictionary = entry.get("summary", {})
			var df := tr("save.day_floor") % [int(sm.get("day", 1)), int(sm.get("floor_num", 1))]
			info_lbl.text = "[%s] %s | %s / %s | %d %s\n%s" % [
				slot_title,
				df,
				MoneyFmt.format_compact(int(sm.get("bank", 0))),
				MoneyFmt.format_compact(int(sm.get("quota", 0))),
				int(sm.get("tickets", 0)),
				tr("save.tickets_fmt"),
				str(entry.get("saved_at", "")),
			]
		else:
			info_lbl.text = "[%s] %s" % [slot_title, tr("save.empty")]
			info_lbl.modulate = Color(1, 1, 1, 0.55)
		hb.add_child(info_lbl)
		if sid != "auto":
			var b_save := Button.new()
			b_save.text = tr("save.btn_save")
			b_save.disabled = not can_manage
			b_save.custom_minimum_size = Vector2(72, 36)
			b_save.pressed.connect(func():
				Audio.play_sfx("btn_press")
				if GameState.save_to_slot(sid):
					show_toast(tr("save.saved_toast"))
				else:
					show_toast(tr("save.failed_toast"))
				_refresh_saves_modal()
			)
			hb.add_child(b_save)
		if exists:
			var b_load := Button.new()
			b_load.text = tr("save.btn_load")
			b_load.disabled = not can_manage
			b_load.custom_minimum_size = Vector2(72, 36)
			b_load.pressed.connect(func():
				Audio.play_sfx("btn_press")
				var res := GameState.load_from_slot(sid)
				if bool(res.get("ok", false)):
					close_modal()
					show_toast(tr("save.loaded_toast"))
					if GameState.network_role == "host":
						Net.sync_loaded_save_to_peers()
					else:
						get_tree().change_scene_to_file(GameState.get_scene_path_for_phase(str(res.get("phase", "lobby"))))
			)
			hb.add_child(b_load)
			var b_del := Button.new()
			b_del.text = tr("save.btn_delete")
			b_del.disabled = not can_manage
			b_del.custom_minimum_size = Vector2(72, 36)
			b_del.pressed.connect(func():
				Audio.play_sfx("key_click")
				SaveManager.delete_slot(sid)
				show_toast(tr("save.deleted_toast"))
				_refresh_saves_modal()
			)
			hb.add_child(b_del)
		_saves_rows.add_child(hb)
