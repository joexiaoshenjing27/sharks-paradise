extends Node3D

var _cam: Camera3D
var _orbit_t: float = 0.0
var _name_edit: LineEdit
var _code_edit: LineEdit
var _status_lbl: Label
var _title_lbl: Label
var _btn_solo: Button
var _btn_continue: Button
var _btn_host: Button
var _btn_join: Button
var _btn_lang: Button
var _btn_feedback: Button
var _feedback_modal: FeedbackModal
var _saves_overlay: CenterContainer
var _saves_rows: VBoxContainer
var _saves_title_lbl: Label
var _saves_close_btn: Button

func _ready() -> void:
	GameState.phase = "main_menu"
	GameState.ui_modal_open = false
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)
	_build_3d_backdrop()
	_build_menu_ui()
	I18n.locale_changed.connect(_retranslate)
	if Net.has_signal("status_changed"):
		Net.status_changed.connect(func(msg): if _status_lbl != null: _status_lbl.text = msg)
	_retranslate(I18n.current_locale)

func _build_3d_backdrop() -> void:
	var we := WorldEnvironment.new()
	var env := Environment.new()
	var sky := Sky.new()
	var sm := ProceduralSkyMaterial.new()
	sm.sky_top_color = Color("#3A6EA5")
	sm.sky_horizon_color = Color("#F5B882")
	sm.ground_bottom_color = Color("#2FA84F")
	sm.ground_horizon_color = Color("#58B96A")
	sky.sky_material = sm
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.78
	env.fog_enabled = true
	env.fog_light_color = Color("#D9A589")
	env.fog_density = 0.006
	we.environment = env
	add_child(we)

	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.light_color = Color("#FFF0D4")
	sun.light_energy = 1.35
	sun.shadow_enabled = true
	sun.rotation_degrees = Vector3(-40.0, 35.0, 0.0)
	add_child(sun)

	# Grass & road strip
	var grass := MeshInstance3D.new()
	var gm := PlaneMesh.new(); gm.size = Vector2(90, 90)
	grass.mesh = gm
	var gmat := StandardMaterial3D.new(); gmat.albedo_color = Color("#34A853"); gmat.roughness = 0.90; gmat.metallic_specular = 0.25
	grass.material_override = gmat
	add_child(grass)

	var road := MeshInstance3D.new()
	var rm := BoxMesh.new(); rm.size = Vector3(24, 0.04, 6.5)
	road.mesh = rm; road.position = Vector3(0, 0.02, 0)
	var rmat := StandardMaterial3D.new(); rmat.albedo_color = Color("#343340"); rmat.roughness = 0.92
	road.material_override = rmat
	add_child(road)

	var limo_sc: PackedScene = load("res://assets/models/limo.glb")
	if limo_sc != null:
		var limo := limo_sc.instantiate()
		limo.position = Vector3(2.2, 0.04, 0.0)
		add_child(limo)

	var p_sc: PackedScene = load("res://characters/puppet.tscn")
	if p_sc != null:
		var p1 := p_sc.instantiate() as PuppetAvatar
		p1.position = Vector3(0.4, 0.04, 2.3)
		p1.body_color = Color("#EFA3B4")
		p1.hat_id = "top_hat"
		add_child(p1)
		var p2 := p_sc.instantiate() as PuppetAvatar
		p2.position = Vector3(1.8, 0.04, 2.6)
		p2.body_color = Color("#4CC9F0")
		p2.hat_id = "cap"
		add_child(p2)

	_cam = Camera3D.new()
	_cam.fov = 62.0
	add_child(_cam)
	_cam.current = true

func _process(delta: float) -> void:
	_orbit_t += delta * 0.18
	if _cam != null:
		var r := 9.2
		_cam.position = Vector3(1.2 + sin(_orbit_t) * r, 3.2, cos(_orbit_t) * r)
		_cam.look_at(Vector3(1.2, 1.1, 0.3), Vector3.UP)

func _build_menu_ui() -> void:
	var cl := CanvasLayer.new()
	add_child(cl)
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.theme = ThemeBuilder.get_theme()
	cl.add_child(root)

	# Left column menu panel
	var panel := PanelContainer.new()
	panel.position = Vector2(48, 86)
	panel.custom_minimum_size = Vector2(360, 520)
	root.add_child(panel)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 14)
	panel.add_child(vb)

	_title_lbl = Label.new()
	_title_lbl.add_theme_font_size_override("font_size", 42)
	_title_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_YELLOW)
	_title_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	vb.add_child(_title_lbl)

	_name_edit = LineEdit.new()
	_name_edit.text = GameState.local_player_name
	_name_edit.custom_minimum_size = Vector2(0, 44)
	_name_edit.text_submitted.connect(func(txt: String): _name_edit.text = GameState.set_player_name_from_input(txt))
	vb.add_child(_name_edit)

	_btn_continue = Button.new()
	_btn_continue.custom_minimum_size = Vector2(0, 50)
	_btn_continue.add_theme_stylebox_override("normal", ThemeBuilder.make_box(Color("#1B4332"), ThemeBuilder.COL_GREEN, 2, 10, 8))
	_btn_continue.pressed.connect(_on_open_saves)
	_btn_continue.visible = SaveManager.has_any_save()
	vb.add_child(_btn_continue)

	_btn_solo = Button.new()
	_btn_solo.custom_minimum_size = Vector2(0, 54)
	_btn_solo.pressed.connect(_on_solo)
	vb.add_child(_btn_solo)

	_btn_host = Button.new()
	_btn_host.custom_minimum_size = Vector2(0, 50)
	_btn_host.pressed.connect(_on_host)
	vb.add_child(_btn_host)

	var jrow := HBoxContainer.new()
	jrow.add_theme_constant_override("separation", 8)
	vb.add_child(jrow)
	_code_edit = LineEdit.new()
	_code_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_code_edit.custom_minimum_size = Vector2(0, 46)
	jrow.add_child(_code_edit)
	_btn_join = Button.new()
	_btn_join.custom_minimum_size = Vector2(120, 46)
	_btn_join.pressed.connect(_on_join)
	jrow.add_child(_btn_join)

	_btn_lang = Button.new()
	_btn_lang.custom_minimum_size = Vector2(0, 44)
	_btn_lang.pressed.connect(func(): I18n.toggle_locale())
	vb.add_child(_btn_lang)

	_btn_feedback = Button.new()
	_btn_feedback.custom_minimum_size = Vector2(0, 42)
	_btn_feedback.pressed.connect(func():
		Audio.play_sfx("btn_press")
		if _feedback_modal != null:
			_feedback_modal.open_panel()
	)
	vb.add_child(_btn_feedback)

	_status_lbl = Label.new()
	_status_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_status_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_status_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_YELLOW)
	vb.add_child(_status_lbl)

	if not OS.has_feature("web"):
		_btn_host.disabled = true
		_btn_join.disabled = true
		_status_lbl.text = tr("coop.web_only")

	# Load Save modal overlay
	_saves_overlay = CenterContainer.new()
	_saves_overlay.set_anchors_preset(Control.PRESET_FULL_RECT)
	_saves_overlay.visible = false
	root.add_child(_saves_overlay)

	var sp := PanelContainer.new()
	sp.custom_minimum_size = Vector2(560, 380)
	_saves_overlay.add_child(sp)
	var svb := VBoxContainer.new()
	svb.add_theme_constant_override("separation", 12)
	sp.add_child(svb)

	_saves_title_lbl = Label.new()
	_saves_title_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_saves_title_lbl.add_theme_font_size_override("font_size", 28)
	svb.add_child(_saves_title_lbl)

	_saves_rows = VBoxContainer.new()
	_saves_rows.add_theme_constant_override("separation", 10)
	svb.add_child(_saves_rows)

	_saves_close_btn = Button.new()
	_saves_close_btn.custom_minimum_size = Vector2(0, 42)
	_saves_close_btn.pressed.connect(func(): _saves_overlay.visible = false)
	svb.add_child(_saves_close_btn)

	_feedback_modal = FeedbackModal.new()
	root.add_child(_feedback_modal)

func _retranslate(_loc: String) -> void:
	if not GameState.has_custom_player_name:
		var digits := ""
		for i in range(GameState.local_player_name.length()):
			var ch := GameState.local_player_name.substr(i, 1)
			if ch >= "0" and ch <= "9":
				digits += ch
		if not digits.is_empty():
			var updated := "%s%s" % [tr("player.default_prefix"), digits]
			GameState.local_player_name = updated
			GameState._auto_player_name = updated
			if _name_edit != null:
				_name_edit.text = updated
	_title_lbl.text = tr("app.title")
	_name_edit.placeholder_text = tr("menu.player_name")
	_code_edit.placeholder_text = tr("menu.room_code")
	_btn_continue.text = tr("menu.continue_save")
	_btn_solo.text = tr("menu.solo")
	_btn_host.text = tr("menu.host")
	_btn_join.text = tr("menu.join")
	_btn_lang.text = "%s: %s" % [tr("menu.language"), "简体中文" if I18n.current_locale == "zh_CN" else "English"]
	if _btn_feedback != null:
		_btn_feedback.text = tr("feedback.btn")
	if _saves_title_lbl != null:
		_saves_title_lbl.text = tr("save.title")
	if _saves_close_btn != null:
		_saves_close_btn.text = tr("settings.close")
	if _saves_overlay != null and _saves_overlay.visible:
		_refresh_save_rows()
	if not OS.has_feature("web"):
		_status_lbl.text = tr("coop.web_only")

func _get_clean_name() -> String:
	var n := GameState.set_player_name_from_input(_name_edit.text)
	_name_edit.text = n
	return n

func _on_open_saves() -> void:
	Audio.play_sfx("btn_press")
	_refresh_save_rows()
	_saves_overlay.visible = true

func _refresh_save_rows() -> void:
	for c in _saves_rows.get_children():
		c.queue_free()
	var slots := SaveManager.list_slots()
	for entry in slots:
		var sid: String = str(entry["slot_id"])
		var exists: bool = bool(entry["exists"])
		var hb := HBoxContainer.new()
		hb.add_theme_constant_override("separation", 10)
		var slot_title := tr("save.slot_auto") if sid == "auto" else ("%s %s" % [tr("save.slot_manual"), sid])
		var info_lbl := Label.new()
		info_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		info_lbl.add_theme_font_size_override("font_size", 16)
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
		if exists:
			var b_load := Button.new()
			b_load.text = tr("save.btn_load")
			b_load.custom_minimum_size = Vector2(76, 38)
			b_load.pressed.connect(func(): _on_load_slot(sid))
			hb.add_child(b_load)
			var b_del := Button.new()
			b_del.text = tr("save.btn_delete")
			b_del.custom_minimum_size = Vector2(76, 38)
			b_del.pressed.connect(func():
				Audio.play_sfx("key_click")
				SaveManager.delete_slot(sid)
				_btn_continue.visible = SaveManager.has_any_save()
				_refresh_save_rows()
			)
			hb.add_child(b_del)
		_saves_rows.add_child(hb)

func _on_load_slot(slot_id: String) -> void:
	Audio.play_sfx("btn_press")
	_get_clean_name()
	GameState.network_role = "solo"
	GameState.room_code = ""
	var res := GameState.load_from_slot(slot_id)
	if bool(res.get("ok", false)):
		_saves_overlay.visible = false
		get_tree().change_scene_to_file(GameState.get_scene_path_for_phase(str(res.get("phase", "lobby"))))

func _on_solo() -> void:
	Audio.play_sfx("btn_press")
	GameState.network_role = "solo"
	GameState.room_code = ""
	GameState.start_new_run(_get_clean_name())
	get_tree().change_scene_to_file("res://scenes/lobby.tscn")

func _on_host() -> void:
	Audio.play_sfx("btn_press")
	Net.host_room(_get_clean_name())

func _on_join() -> void:
	Audio.play_sfx("btn_press")
	var code := _code_edit.text.strip_edges().to_upper()
	if code.is_empty():
		_status_lbl.text = tr("coop.err_not_found")
		return
	Net.join_room(code, _get_clean_name())
