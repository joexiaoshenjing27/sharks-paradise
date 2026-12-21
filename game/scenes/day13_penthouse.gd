class_name Day13Penthouse
extends Node3D

signal ending_triggered(ending_id: String, final_bank: int)

const FINAL_DEBT: int = 14000000
const FLIP_DURATION_SEC: float = 2.4

var player: Node3D
var hud: CanvasLayer

var _coin_pivot: Node3D = null
var _coin_base_y: float = 2.15
var _flip_active: bool = false
var _flip_elapsed: float = 0.0
var _flip_result: Dictionary = {}
var _ending_reached: bool = false

var _ending_layer: CanvasLayer = null
var _ending_title_lbl: Label = null
var _ending_body_lbl: Label = null
var _ending_bank_lbl: Label = null
var _ending_panel: PanelContainer = null

# ── Pure Deterministic Ending Helpers (Headless-Testable) ────────────────────
static func can_pay_debt(bank: int) -> bool:
	return bank >= FINAL_DEBT

static func resolve_debt_payoff(bank: int) -> Dictionary:
	if bank < FINAL_DEBT:
		return {
			"ok": false,
			"ending_id": "",
			"shortfall": FINAL_DEBT - bank,
			"final_bank": bank,
		}
	return {
		"ok": true,
		"ending_id": "debt_paid",
		"shortfall": 0,
		"final_bank": bank - FINAL_DEBT,
	}

static func resolve_coin_flip(bank: int, rng: SeededRNG) -> Dictionary:
	var heads: bool = rng.next() < 0.5
	if heads:
		return {
			"ok": true,
			"heads": true,
			"ending_id": "double_win",
			"final_bank": bank * 2,
		}
	return {
		"ok": true,
		"heads": false,
		"ending_id": "double_lose",
		"final_bank": 0,
	}

func _gs() -> Node:
	return get_node_or_null("/root/GameState") if is_inside_tree() else null

func _play_sfx(sfx_name: String) -> void:
	if is_inside_tree():
		var au := get_node_or_null("/root/Audio")
		if au != null and au.has_method("play_sfx"):
			au.call("play_sfx", sfx_name)

# ── Scene Construction ───────────────────────────────────────────────────────
func _ready() -> void:
	var gs := _gs()
	if gs != null:
		gs.set("phase", "day13")
	_build_environment()
	_build_penthouse_hall()
	_build_day13_props()
	_build_ending_modal()
	_spawn_player_and_hud()

func _build_environment() -> void:
	var we := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("#090A0D")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#4B3F28")
	env.ambient_light_energy = 0.75
	env.fog_enabled = true
	env.fog_light_color = Color("#121016")
	env.fog_density = 0.008
	we.environment = env
	add_child(we)

	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.light_color = Color("#FFE3B3")
	sun.light_energy = 1.15
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 18.0
	sun.rotation_degrees = Vector3(-55.0, 20.0, 0.0)
	add_child(sun)

	# 4 non-shadow warm penthouse ceiling lights
	for lp in [
		Vector3(0.0, 6.2, -6.5),
		Vector3(-7.5, 6.2, -2.5),
		Vector3(7.5, 6.2, -2.5),
		Vector3(0.0, 6.2, 6.0),
	]:
		var ol := OmniLight3D.new()
		ol.position = lp
		ol.light_color = Color("#FFD580")
		ol.light_energy = 2.4
		ol.omni_range = 16.0
		ol.shadow_enabled = false
		add_child(ol)

func _build_penthouse_hall() -> void:
	var sb := StaticBody3D.new()
	# Floor + 4 perimeter walls
	var colliders := [
		[Vector3(0, -0.25, 0), Vector3(34.0, 0.5, 34.0)],
		[Vector3(0, 4.0, -17.0), Vector3(34.0, 8.0, 0.5)],
		[Vector3(0, 4.0, 17.0), Vector3(34.0, 8.0, 0.5)],
		[Vector3(-17.0, 4.0, 0), Vector3(0.5, 8.0, 34.0)],
		[Vector3(17.0, 4.0, 0), Vector3(0.5, 8.0, 34.0)],
	]
	for sp in colliders:
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = sp[1]
		cs.shape = bs
		cs.position = sp[0]
		sb.add_child(cs)
	add_child(sb)

	var m_floor := StandardMaterial3D.new()
	m_floor.albedo_color = Color("#14151A")
	m_floor.roughness = 0.35
	m_floor.metallic = 0.15

	var m_carpet := StandardMaterial3D.new()
	m_carpet.albedo_color = Color("#991B1B")
	m_carpet.roughness = 0.88

	var m_gold := StandardMaterial3D.new()
	m_gold.albedo_color = Color("#E5B454")
	m_gold.roughness = 0.28
	m_gold.metallic = 0.80

	var m_wall := StandardMaterial3D.new()
	m_wall.albedo_color = Color("#181920")
	m_wall.roughness = 0.65

	# Marble Floor
	_add_box_mesh(Vector3(34.0, 0.2, 34.0), Vector3(0, -0.1, 0), m_floor)
	# Red Velvet Carpet Runner + Gold Trim
	_add_box_mesh(Vector3(4.5, 0.04, 24.0), Vector3(0, 0.02, -1.0), m_carpet)
	_add_box_mesh(Vector3(0.18, 0.05, 24.0), Vector3(-2.34, 0.025, -1.0), m_gold)
	_add_box_mesh(Vector3(0.18, 0.05, 24.0), Vector3(2.34, 0.025, -1.0), m_gold)

	# Perimeter walls
	_add_box_mesh(Vector3(34.0, 7.8, 0.4), Vector3(0, 3.9, -17.0), m_wall)
	_add_box_mesh(Vector3(34.0, 7.8, 0.4), Vector3(0, 3.9, 17.0), m_wall)
	_add_box_mesh(Vector3(0.4, 7.8, 34.0), Vector3(-17.0, 3.9, 0), m_wall)
	_add_box_mesh(Vector3(0.4, 7.8, 34.0), Vector3(17.0, 3.9, 0), m_wall)

	# Overhead Golden Banner
	var banner := Label3D.new()
	banner.font = UiFonts.main_font()
	banner.font_size = 76
	banner.pixel_size = 0.008
	banner.modulate = Color("#FACC15")
	banner.outline_size = 10
	banner.outline_modulate = Color("#090A0D")
	banner.position = Vector3(0, 6.85, -12.0)
	banner.text = "%s\n%s" % [tr("day13.banner_title"), tr("day13.banner_sub")]
	add_child(banner)

func _add_box_mesh(sz: Vector3, pos: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = sz
	mi.mesh = bm
	mi.position = pos
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	return mi

func _build_day13_props() -> void:
	# 1. Center Giant Emerald & Gold $14,000,000 Debt Payoff ATM
	var atm_sc: PackedScene = load("res://assets/models/debt_atm.glb")
	if atm_sc != null:
		var atm := atm_sc.instantiate() as Node3D
		atm.position = Vector3(0.0, 0.0, -6.5)
		ItemManager._disable_shadows_recursive(atm)
		add_child(atm)
		ColliderUtil.add_mesh_aabb_collider(atm, 0.06)
		var atm_proxy := InteractProxy.attach(atm, Vector3(2.8, 3.8, 2.0), "day13.atm_interact", func(_p):
			_on_interact_debt_atm()
		, "", Vector3(0.0, 1.9, 0.0))
		if atm_proxy != null and atm_proxy.has_method("set_front_facing"):
			atm_proxy.call("set_front_facing", Vector3(0.0, 0.0, 1.0), 0.15)
		var atm_lbl := Label3D.new()
		atm_lbl.font = UiFonts.main_font()
		atm_lbl.font_size = 48
		atm_lbl.pixel_size = 0.005
		atm_lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		atm_lbl.modulate = Color("#34D399")
		atm_lbl.outline_size = 8
		atm_lbl.outline_modulate = Color("#090A0D")
		atm_lbl.position = Vector3(0.0, 4.15, 0.25)
		atm_lbl.text = "%s\n$14,000,000" % tr("day13.atm_title")
		atm.add_child(atm_lbl)

	# 2. Left Double-or-Nothing Giant Spinning Gold Coin Pedestal
	var coin_sc: PackedScene = load("res://assets/models/giant_coin.glb")
	if coin_sc != null:
		var coin_root := coin_sc.instantiate() as Node3D
		coin_root.position = Vector3(-7.5, 0.0, -2.5)
		coin_root.rotation.y = 0.45
		ItemManager._disable_shadows_recursive(coin_root)
		add_child(coin_root)
		ColliderUtil.add_cylinder_collider(coin_root, 1.22, 1.35, Vector3(0.0, 0.68, 0.0))
		_coin_pivot = coin_root.find_child("CoinPivot", true, false) as Node3D
		if _coin_pivot != null:
			_coin_base_y = _coin_pivot.position.y
		InteractProxy.attach(coin_root, Vector3(2.4, 3.5, 2.4), "day13.coin_interact", func(_p):
			_on_interact_giant_coin()
		, "", Vector3(0.0, 1.75, 0.0))
		var coin_lbl := Label3D.new()
		coin_lbl.font = UiFonts.main_font()
		coin_lbl.font_size = 46
		coin_lbl.pixel_size = 0.005
		coin_lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		coin_lbl.modulate = Color("#FACC15")
		coin_lbl.outline_size = 8
		coin_lbl.outline_modulate = Color("#090A0D")
		coin_lbl.position = Vector3(0.0, 3.65, 0.0)
		coin_lbl.text = tr("day13.coin_title")
		coin_root.add_child(coin_lbl)

	# 3. Rear Shark King Penthouse Throne
	var throne_sc: PackedScene = load("res://assets/models/penthouse_throne.glb")
	if throne_sc != null:
		var throne := throne_sc.instantiate() as Node3D
		throne.position = Vector3(0.0, 0.0, -13.2)
		ItemManager._disable_shadows_recursive(throne)
		add_child(throne)
		ColliderUtil.add_mesh_aabb_collider(throne, 0.06)

func _on_interact_debt_atm() -> void:
	if _ending_reached or _flip_active:
		return
	var gs := _gs()
	var bank_val: int = int(gs.get("bank")) if gs != null else 0
	var res := resolve_debt_payoff(bank_val)
	if not bool(res["ok"]):
		_play_sfx("lose")
		if hud != null and hud.has_method("show_toast"):
			hud.call("show_toast", tr("day13.atm_not_enough"))
		return
	_ending_reached = true
	if gs != null and gs.call("is_authority"):
		gs.call("add_balance", -FINAL_DEBT, "Debt Paid", str(gs.get("local_player_name")))
	_play_sfx("win")
	_show_ending("debt_paid", int(res["final_bank"]))

func _on_interact_giant_coin() -> void:
	if _ending_reached or _flip_active:
		return
	var gs := _gs()
	var seed_str: String = str(gs.get("day_seed")) if gs != null else "day13"
	var bank_val: int = int(gs.get("bank")) if gs != null else 0
	var rng := SeededRNG.new(seed_str + "::day13_coin::" + str(bank_val))
	_flip_result = resolve_coin_flip(bank_val, rng)
	_flip_active = true
	_flip_elapsed = 0.0
	_play_sfx("coin")
	if hud != null and hud.has_method("show_toast"):
		hud.call("show_toast", tr("day13.coin_flipping"))

func _process(delta: float) -> void:
	if _coin_pivot == null or not is_instance_valid(_coin_pivot):
		return
	if not _flip_active:
		_coin_pivot.rotate_y(delta * 1.15)
		return

	_flip_elapsed += delta
	var u: float = clampf(_flip_elapsed / FLIP_DURATION_SEC, 0.0, 1.0)
	var arc: float = 4.0 * u * (1.0 - u)
	_coin_pivot.position.y = _coin_base_y + arc * 3.2
	_coin_pivot.rotation.x = u * TAU * 6.0 + (0.0 if bool(_flip_result.get("heads", true)) else PI)
	_coin_pivot.rotation.y += delta * 2.5

	if u >= 1.0:
		_flip_active = false
		_ending_reached = true
		_coin_pivot.position.y = _coin_base_y
		var ending_id: String = str(_flip_result["ending_id"])
		var final_bank: int = int(_flip_result["final_bank"])
		var gs := _gs()
		if gs != null and gs.call("is_authority"):
			var cur_bank: int = int(gs.get("bank"))
			gs.call("add_balance", final_bank - cur_bank, "Double or Nothing", str(gs.get("local_player_name")))
		_play_sfx("win" if ending_id == "double_win" else "lose")
		_show_ending(ending_id, final_bank)

# ── Ending Modal (3 Distinct Endings + Return to Lobby / New Run) ────────────
func _build_ending_modal() -> void:
	_ending_layer = CanvasLayer.new()
	_ending_layer.name = "Day13EndingModal"
	_ending_layer.layer = 60
	_ending_layer.visible = false
	add_child(_ending_layer)

	var bg := ColorRect.new()
	bg.anchor_right = 1.0
	bg.anchor_bottom = 1.0
	bg.color = Color(0.03, 0.02, 0.05, 0.84)
	_ending_layer.add_child(bg)

	var center := CenterContainer.new()
	center.anchor_right = 1.0
	center.anchor_bottom = 1.0
	_ending_layer.add_child(center)

	_ending_panel = PanelContainer.new()
	_ending_panel.custom_minimum_size = Vector2(620, 0)
	_ending_panel.theme = ThemeBuilder.get_theme()
	center.add_child(_ending_panel)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 16)
	_ending_panel.add_child(vb)

	_ending_title_lbl = Label.new()
	_ending_title_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_ending_title_lbl.add_theme_font_size_override("font_size", 36)
	vb.add_child(_ending_title_lbl)

	_ending_body_lbl = Label.new()
	_ending_body_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_ending_body_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	vb.add_child(_ending_body_lbl)

	_ending_bank_lbl = Label.new()
	_ending_bank_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_ending_bank_lbl.add_theme_font_size_override("font_size", 26)
	_ending_bank_lbl.modulate = Color("#FACC15")
	vb.add_child(_ending_bank_lbl)

	var btns := HBoxContainer.new()
	btns.alignment = BoxContainer.ALIGNMENT_CENTER
	btns.add_theme_constant_override("separation", 16)
	vb.add_child(btns)

	var new_run_btn := Button.new()
	new_run_btn.text = tr("day13.btn_new_run")
	new_run_btn.custom_minimum_size = Vector2(210, 50)
	new_run_btn.pressed.connect(_on_return_to_lobby)
	btns.add_child(new_run_btn)

	var menu_btn := Button.new()
	menu_btn.text = tr("menu.back_to_menu")
	menu_btn.custom_minimum_size = Vector2(210, 50)
	menu_btn.pressed.connect(_on_back_to_menu)
	btns.add_child(menu_btn)

func _show_ending(ending_id: String, final_bank: int) -> void:
	ending_triggered.emit(ending_id, final_bank)
	if _ending_layer == null:
		return
	match ending_id:
		"debt_paid":
			_ending_title_lbl.text = tr("day13.ending_debt_paid_title")
			_ending_title_lbl.modulate = Color("#3EE06B")
			_ending_body_lbl.text = tr("day13.ending_debt_paid_desc")
		"double_win":
			_ending_title_lbl.text = tr("day13.ending_jackpot_title")
			_ending_title_lbl.modulate = Color("#FACC15")
			_ending_body_lbl.text = tr("day13.ending_jackpot_desc")
		_:
			_ending_title_lbl.text = tr("day13.ending_defeat_title")
			_ending_title_lbl.modulate = Color("#FF4D4D")
			_ending_body_lbl.text = tr("day13.ending_defeat_desc")

	_ending_bank_lbl.text = "%s: %s" % [tr("day13.final_bank"), MoneyFmt.format_full(final_bank)]
	_ending_layer.visible = true
	var gs := _gs()
	if gs != null:
		gs.set("ui_modal_open", true)
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)

func _on_return_to_lobby() -> void:
	var gs := _gs()
	if gs != null:
		gs.set("ui_modal_open", false)
	var net_n := get_node_or_null("/root/Net") if is_inside_tree() else null
	if net_n != null and net_n.has_method("request_lobby_action"):
		net_n.call("request_lobby_action", "restart_run")
		return
	if gs != null and gs.call("is_authority"):
		gs.call("start_new_run", str(gs.get("local_player_name")), gs.get("rules"))
	get_tree().change_scene_to_file("res://scenes/lobby.tscn")

func _on_back_to_menu() -> void:
	var gs := _gs()
	if gs != null:
		gs.set("ui_modal_open", false)
		gs.set("phase", "main_menu")
	var net_n := get_node_or_null("/root/Net") if is_inside_tree() else null
	if net_n != null and net_n.has_method("leave_room"):
		net_n.call("leave_room")
	get_tree().change_scene_to_file("res://scenes/main_menu.tscn")

func _spawn_player_and_hud() -> void:
	var p_sc: PackedScene = load("res://player/player.tscn")
	if p_sc != null:
		player = p_sc.instantiate() as Node3D
		player.position = Vector3(0.0, 0.2, 8.5)
		add_child(player)
	var h_sc: PackedScene = load("res://ui/hud.tscn")
	if h_sc != null:
		hud = h_sc.instantiate() as CanvasLayer
		add_child(hud)
	if player != null and hud != null and player.has_signal("hover_changed") and hud.has_method("set_hover"):
		player.connect("hover_changed", Callable(hud, "set_hover"))
