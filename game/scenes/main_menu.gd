extends Node3D

var _cam: Camera3D
var _orbit_t: float = 0.0
var _name_edit: LineEdit
var _code_edit: LineEdit
var _status_lbl: Label
var _title_lbl: Label
var _btn_solo: Button
var _btn_host: Button
var _btn_join: Button
var _btn_lang: Button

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
	vb.add_child(_name_edit)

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

	_status_lbl = Label.new()
	_status_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_status_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_status_lbl.add_theme_color_override("font_color", ThemeBuilder.COL_YELLOW)
	vb.add_child(_status_lbl)

	if not OS.has_feature("web"):
		_btn_host.disabled = true
		_btn_join.disabled = true
		_status_lbl.text = tr("coop.web_only")

func _retranslate(_loc: String) -> void:
	_title_lbl.text = tr("app.title")
	_name_edit.placeholder_text = tr("menu.player_name")
	_code_edit.placeholder_text = tr("menu.room_code")
	_btn_solo.text = tr("menu.solo")
	_btn_host.text = tr("menu.host")
	_btn_join.text = tr("menu.join")
	_btn_lang.text = "%s: %s" % [tr("menu.language"), "简体中文" if I18n.current_locale == "zh_CN" else "English"]
	if not OS.has_feature("web"):
		_status_lbl.text = tr("coop.web_only")

func _get_clean_name() -> String:
	var n := _name_edit.text.strip_edges()
	return n if not n.is_empty() else "Player"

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
