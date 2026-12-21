extends Node3D

## Quota-Failed Burial Pit Scene:
## Players arrive in the moonlit desert clearing where a deep 6x4x6m burial pit is dug.
## Players must ALL jump down into the pit before the run ends and resets to Day 1!

var player: PlayerController
var hud: GameHUD
var _limo: LimoVehicle
var _pit_sign: Label3D
var _remote_avatars: Dictionary = {}
var _local_fallen: bool = false
var _end_overlay: CanvasLayer = null
var _end_rect: ColorRect = null
var _end_label: Label = null

func _ready() -> void:
	GameState.phase = "burial_pit"
	_build_environment()
	_build_pit_terrain()
	_build_props()
	_build_end_overlay()
	_spawn_player_and_hud()

	if Net.has_signal("pit_progress_changed"):
		Net.pit_progress_changed.connect(_on_pit_progress)
	if Net.has_signal("remote_pose_received"):
		Net.remote_pose_received.connect(_on_remote_pose)
	if Net.has_signal("players_changed"):
		Net.players_changed.connect(_sync_remote_avatars)
	_sync_remote_avatars()

	if _limo != null:
		_limo.play_arrival_fade_in()
	if hud != null:
		hud.show_toast(tr("pit.intro_toast"))

func _make_mat(hex: String, rough: float = 0.92, metal: float = 0.0, emit_hex: String = "", emit_e: float = 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(hex)
	m.roughness = rough
	m.metallic = metal
	if not emit_hex.is_empty():
		m.emission_enabled = true
		m.emission = Color(emit_hex)
		m.emission_energy_multiplier = emit_e
	return m

func _add_box(parent: Node3D, sz: Vector3, pos: Vector3, mat: Material, solid: bool = true, rot_deg: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = sz
	mi.mesh = bm
	mi.position = pos
	mi.rotation_degrees = rot_deg
	mi.material_override = mat
	parent.add_child(mi)
	if solid:
		ColliderUtil.add_box_collider(parent, sz, pos, 1, "PitCol")
	return mi

func _build_environment() -> void:
	var we := WorldEnvironment.new()
	var env := Environment.new()
	var sky := Sky.new()
	var sm := ProceduralSkyMaterial.new()
	sm.sky_top_color = Color("#070812")
	sm.sky_horizon_color = Color("#1B1426")
	sm.ground_bottom_color = Color("#17110D")
	sm.ground_horizon_color = Color("#241914")
	sky.sky_material = sm
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#453B5E")
	env.ambient_light_energy = 0.68
	env.fog_enabled = true
	env.fog_light_color = Color("#14101C")
	env.fog_density = 0.018
	we.environment = env
	add_child(we)

	var moon := DirectionalLight3D.new()
	moon.light_color = Color("#9CB8E8")
	moon.light_energy = 0.85
	moon.rotation_degrees = Vector3(-42.0, -35.0, 0.0)
	moon.shadow_enabled = true
	add_child(moon)

	# Warm dramatic spotlight / headlights illuminating the pit
	var pit_light := OmniLight3D.new()
	pit_light.position = Vector3(0.0, 3.2, -1.5)
	pit_light.light_color = Color("#FFE2A8")
	pit_light.light_energy = 2.6
	pit_light.omni_range = 15.0
	pit_light.shadow_enabled = false
	add_child(pit_light)

	var red_glow := OmniLight3D.new()
	red_glow.position = Vector3(0.0, -3.2, -4.0)
	red_glow.light_color = Color("#FF3B3B")
	red_glow.light_energy = 1.9
	red_glow.omni_range = 9.0
	red_glow.shadow_enabled = false
	add_child(red_glow)

func _build_pit_terrain() -> void:
	var m_ground := _make_mat("#3B2B20", 0.95)
	var m_dirt := _make_mat("#2A1D15", 0.96)
	var m_pit_floor := _make_mat("#1C130E", 0.98)
	var m_wood := _make_mat("#6B4423", 0.88)

	# Pit opening: x in [-3.0, +3.0], z in [-6.0, -2.0], depth = 6.0m (y = -6.0)
	# 4 surrounding solid ground slabs leaving the rectangular pit completely open!
	_add_box(self, Vector3(36.0, 0.6, 18.0), Vector3(0.0, -0.3, 7.0), m_ground, true)     # South (+Z, z from -2 to +16)
	_add_box(self, Vector3(36.0, 0.6, 14.0), Vector3(0.0, -0.3, -13.0), m_ground, true)   # North (-Z, z from -20 to -6)
	_add_box(self, Vector3(15.0, 0.6, 4.0),  Vector3(-10.5, -0.3, -4.0), m_ground, true)  # West (-X, x from -18 to -3)
	_add_box(self, Vector3(15.0, 0.6, 4.0),  Vector3( 10.5, -0.3, -4.0), m_ground, true)  # East (+X, x from +3 to +18)

	# Pit interior vertical dirt walls & bottom floor at y = -6.0
	_add_box(self, Vector3(6.4, 0.5, 4.4), Vector3(0.0, -6.25, -4.0), m_pit_floor, true)
	_add_box(self, Vector3(6.4, 6.2, 0.4), Vector3(0.0, -3.1, -6.2), m_dirt, true)  # North pit wall
	_add_box(self, Vector3(6.4, 6.2, 0.4), Vector3(0.0, -3.1, -1.8), m_dirt, true)  # South pit wall
	_add_box(self, Vector3(0.4, 6.2, 4.4), Vector3(-3.2, -3.1, -4.0), m_dirt, true) # West pit wall
	_add_box(self, Vector3(0.4, 6.2, 4.4), Vector3( 3.2, -3.1, -4.0), m_dirt, true) # East pit wall

	# Timber border beams around pit rim
	_add_box(self, Vector3(6.3, 0.16, 0.22), Vector3(0.0, 0.08, -1.92), m_wood, false)
	_add_box(self, Vector3(6.3, 0.16, 0.22), Vector3(0.0, 0.08, -6.08), m_wood, false)
	_add_box(self, Vector3(0.22, 0.16, 4.3), Vector3(-3.08, 0.08, -4.0), m_wood, false)
	_add_box(self, Vector3(0.22, 0.16, 4.3), Vector3( 3.08, 0.08, -4.0), m_wood, false)

	# Perimeter boundary walls so nobody wanders off the desert clearing
	ColliderUtil.add_box_collider(self, Vector3(32.0, 10.0, 0.8), Vector3(0.0, 5.0, 14.0), 1, "PitBoundS")
	ColliderUtil.add_box_collider(self, Vector3(32.0, 10.0, 0.8), Vector3(0.0, 5.0, -14.0), 1, "PitBoundN")
	ColliderUtil.add_box_collider(self, Vector3(0.8, 10.0, 28.0), Vector3(-15.0, 5.0, 0.0), 1, "PitBoundW")
	ColliderUtil.add_box_collider(self, Vector3(0.8, 10.0, 28.0), Vector3( 15.0, 5.0, 0.0), 1, "PitBoundE")

func _build_props() -> void:
	var m_mound := _make_mat("#4D3728", 0.95)
	var m_wood := _make_mat("#7C4D2B", 0.88)
	var m_metal := _make_mat("#94A3B8", 0.45, 0.55)

	# Dirt mounds beside the pit (with colliders)
	for mspec in [
		[Vector3(-5.2, 0.55, -4.4), Vector3(2.8, 1.1, 3.6)],
		[Vector3( 5.4, 0.65, -4.0), Vector3(3.0, 1.3, 3.8)],
		[Vector3( 0.0, 0.55, -8.2), Vector3(4.2, 1.1, 2.2)],
	]:
		_add_box(self, mspec[1], mspec[0], m_mound, true)

	# Shovel stuck into the right dirt mound
	_add_box(self, Vector3(0.07, 1.45, 0.07), Vector3(4.6, 1.6, -3.5), m_wood, false, Vector3(0.0, 0.0, 18.0))
	_add_box(self, Vector3(0.30, 0.36, 0.05), Vector3(4.8, 0.95, -3.5), m_metal, false, Vector3(0.0, 0.0, 18.0))

	# Wooden warning sign behind the pit
	_add_box(self, Vector3(0.18, 2.8, 0.18), Vector3(0.0, 1.4, -7.2), m_wood, true)
	_add_box(self, Vector3(3.4, 1.2, 0.14), Vector3(0.0, 2.45, -7.12), m_wood, false)
	_pit_sign = Label3D.new()
	_pit_sign.font = UiFonts.main_font()
	_pit_sign.font_size = 54
	_pit_sign.pixel_size = 0.0042
	_pit_sign.modulate = Color("#FF6B6B")
	_pit_sign.outline_size = 8
	_pit_sign.outline_modulate = Color("#0F0C18")
	_pit_sign.position = Vector3(0.0, 2.45, -7.02)
	var total := maxi(1, GameState.players.size())
	_pit_sign.text = "%s\n%s 0/%d" % [tr("pit.sign_title"), tr("pit.progress"), total]
	add_child(_pit_sign)

	# Jeff's Limo parked behind players with headlights pointing toward the pit
	_limo = LimoVehicle.new()
	_limo.position = Vector3(0.0, 0.04, 7.6)
	_limo.rotation.y = PI * 0.5 # Front (+X local) faces -Z (toward the pit!)
	add_child(_limo)
	_limo.set_door_open(false, false)
	_limo.set_sign_text(tr("pit.no_escape"))

func _build_end_overlay() -> void:
	_end_overlay = CanvasLayer.new()
	# Keep below GameHUD (layer 10) so Pause / Host-Left modals are never obscured
	_end_overlay.layer = 8
	_end_rect = ColorRect.new()
	_end_rect.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_end_rect.color = Color(0.08, 0.05, 0.03, 0.0)
	_end_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_end_overlay.add_child(_end_rect)

	_end_label = Label.new()
	_end_label.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	_end_label.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_end_label.grow_vertical = Control.GROW_DIRECTION_BOTH
	_end_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_end_label.add_theme_font_override("font", UiFonts.main_font())
	_end_label.add_theme_font_size_override("font_size", 46)
	_end_label.add_theme_color_override("font_color", Color("#FF5A5F"))
	_end_label.text = ""
	_end_label.visible = false
	_end_overlay.add_child(_end_label)
	add_child(_end_overlay)

func _spawn_player_and_hud() -> void:
	var p_sc: PackedScene = load("res://player/player.tscn")
	if p_sc != null:
		player = p_sc.instantiate() as PlayerController
		player.position = Vector3(0.0, 0.2, 2.2)
		player.rotation.y = 0.0 # Facing -Z directly at the pit!
		player.allow_pit_fall = true
		add_child(player)
	var h_sc: PackedScene = load("res://ui/hud.tscn")
	if h_sc != null:
		hud = h_sc.instantiate() as GameHUD
		add_child(hud)
	if player != null and hud != null:
		player.hover_changed.connect(hud.set_hover)

func _process(_delta: float) -> void:
	if not _local_fallen and player != null:
		var p := player.global_position
		if p.y < -3.0 and absf(p.x) <= 3.3 and p.z <= -1.6 and p.z >= -6.4:
			_local_fallen = true
			Audio.play_sfx("lose", 0.0)
			Net.request_pit_fallen()

func _on_pit_progress(fallen_count: int, total: int, all_fallen: bool) -> void:
	if _pit_sign != null:
		_pit_sign.text = "%s\n%s %d/%d" % [tr("pit.sign_title"), tr("pit.progress"), fallen_count, total]
	if hud != null:
		hud.show_toast("%s %d/%d" % [tr("pit.progress"), fallen_count, total])
	if all_fallen:
		if _end_label != null:
			_end_label.text = tr("pit.all_fallen_reset")
			_end_label.visible = true
		if _end_rect != null:
			var tw := create_tween()
			tw.tween_property(_end_rect, "color:a", 0.96, 2.2).set_trans(Tween.TRANS_SINE)

func _sync_remote_avatars() -> void:
	for pid in _remote_avatars.keys():
		if not GameState.players.has(pid) or pid == GameState.local_peer_id:
			(_remote_avatars[pid] as Node).queue_free()
			_remote_avatars.erase(pid)
	var p_sc: PackedScene = load("res://characters/puppet.tscn")
	if p_sc == null:
		return
	for pid in GameState.players.keys():
		if int(pid) == GameState.local_peer_id:
			continue
		var pinfo: Dictionary = GameState.players[pid]
		var av: PuppetAvatar = _remote_avatars.get(pid, null)
		if av == null:
			av = p_sc.instantiate() as PuppetAvatar
			av.peer_id = int(pid)
			add_child(av)
			_remote_avatars[pid] = av
		av.set_display_name(str(pinfo.get("name", "Player")))
		av.apply_cosmetics(
			Color(str(pinfo.get("color", "#6BC5F2"))),
			str(pinfo.get("hat", "none")),
			str(pinfo.get("outfit", "none")),
			str(pinfo.get("accessory", "none")),
			str(pinfo.get("neck_accessory", "none"))
		)
		var bp: Dictionary = pinfo.get("body_parts", {})
		if not bp.is_empty():
			av.set_body_parts(bool(bp.get("eye", true)), bool(bp.get("mouth", true)), bool(bp.get("body", true)))
		av.visible = str(pinfo.get("phase", "")) == "burial_pit"
		av.set_collider_enabled(av.visible)

func _on_remote_pose(pid: int, pos: Vector3, rot_y: float, p_phase: String) -> void:
	if pid == GameState.local_peer_id:
		return
	var av: PuppetAvatar = _remote_avatars.get(pid, null)
	if av != null:
		av.visible = (p_phase == "burial_pit")
		av.set_collider_enabled(av.visible)
		if av.visible:
			av.push_remote_pose(pos, rot_y)
