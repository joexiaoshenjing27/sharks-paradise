extends Node3D

## Grand Casino Entrance Plaza:
## - "arrive" mode: Players step out of Jeff's Limo -> walk down red carpet -> open Casino Main Doors -> enter Elevator!
## - "return_early" / "return_timeout" mode: Players exit Main Doors -> board Jeff's Limo -> all seated -> drive to Summary (if quota met) or Burial Pit (if failed)!

var player: PlayerController
var hud: GameHUD
var _limo: LimoVehicle
var _door_l: Node3D
var _door_r: Node3D
var _door_col_l: CollisionShape3D
var _door_col_r: CollisionShape3D
var _main_doors_open: bool = false
var _elev_sign: Label3D
var _remote_avatars: Dictionary = {}
var _seated_peers: Dictionary = {}

func _ready() -> void:
	GameState.phase = "casino_entrance"
	_build_environment()
	_build_plaza_and_facade()
	_build_limo()
	_spawn_player_and_hud()

	if Net.has_signal("limo_seats_changed"):
		Net.limo_seats_changed.connect(_on_limo_seats_changed)
	if Net.has_signal("limo_departing"):
		Net.limo_departing.connect(_on_limo_departing)
	if Net.has_signal("ready_state_changed"):
		Net.ready_state_changed.connect(_on_ready_state)
	if Net.has_signal("remote_pose_received"):
		Net.remote_pose_received.connect(_on_remote_pose)
	if Net.has_signal("players_changed"):
		Net.players_changed.connect(_sync_remote_avatars)
	GameState.phase_changed.connect(_on_phase_changed)
	_sync_remote_avatars()

	if _limo != null:
		_limo.play_arrival_fade_in()
	if hud != null:
		if GameState.entrance_mode == "return_timeout":
			hud.show_toast(tr("entrance.timeout_toast"))
		elif GameState.entrance_mode == "return_early":
			hud.show_toast(tr("entrance.return_toast"))
		else:
			hud.show_toast(tr("entrance.arrive_toast"))

func _make_mat(hex: String, rough: float = 0.78, metal: float = 0.08, emit_hex: String = "", emit_e: float = 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(hex)
	m.roughness = rough
	m.metallic = metal
	if not emit_hex.is_empty():
		m.emission_enabled = true
		m.emission = Color(emit_hex)
		m.emission_energy_multiplier = emit_e
	return m

func _add_box(parent: Node3D, sz: Vector3, pos: Vector3, mat: Material, solid: bool = true) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = sz
	mi.mesh = bm
	mi.position = pos
	mi.material_override = mat
	parent.add_child(mi)
	if solid:
		ColliderUtil.add_box_collider(parent, sz, pos, 1, "EntCol")
	return mi

func _build_environment() -> void:
	var we := WorldEnvironment.new()
	var env := Environment.new()
	var sky := Sky.new()
	var sm := ProceduralSkyMaterial.new()
	sm.sky_top_color = Color("#0D0A1E")
	sm.sky_horizon_color = Color("#341B4F")
	sm.ground_bottom_color = Color("#120F1C")
	sm.ground_horizon_color = Color("#241838")
	sky.sky_material = sm
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#6C5294")
	env.ambient_light_energy = 0.85
	env.fog_enabled = true
	env.fog_light_color = Color("#241538")
	env.fog_density = 0.010
	we.environment = env
	add_child(we)

	var moon := DirectionalLight3D.new()
	moon.light_color = Color("#FFE3B8")
	moon.light_energy = 1.15
	moon.rotation_degrees = Vector3(-48.0, 24.0, 0.0)
	moon.shadow_enabled = true
	add_child(moon)

	for lx in [-5.0, 5.0]:
		var ol := OmniLight3D.new()
		ol.position = Vector3(lx, 4.4, -4.5)
		ol.light_color = Color("#FFCA58")
		ol.light_energy = 2.4
		ol.omni_range = 14.0
		ol.shadow_enabled = false
		add_child(ol)

func _build_plaza_and_facade() -> void:
	var m_pave := _make_mat("#262432", 0.90)
	var m_road := _make_mat("#1C1A24", 0.94)
	var m_carpet := _make_mat("#B91C1C", 0.88)
	var m_gold := _make_mat("#F5BE32", 0.32, 0.65)
	var m_wall := _make_mat("#1E1630", 0.80)
	var m_pillar := _make_mat("#EAE2D6", 0.72)
	var m_neon_pink := _make_mat("#FF4FA3", 0.25, 0.0, "#FF4FA3", 2.2)
	var m_neon_gold := _make_mat("#FFD23F", 0.25, 0.0, "#FFD23F", 2.0)
	var m_door_glass := _make_mat("#38BDF8", 0.25, 0.2, "#1D4ED8", 0.4)
	var m_foyer_floor := _make_mat("#311B4F", 0.85)
	var m_elev_metal := _make_mat("#94A3B8", 0.40, 0.55)

	# Ground slab
	_add_box(self, Vector3(36.0, 0.4, 34.0), Vector3(0.0, -0.2, 0.0), m_pave, true)
	# Driveway road for Limo at +Z
	_add_box(self, Vector3(34.0, 0.04, 6.2), Vector3(0.0, 0.02, 7.6), m_road, false)
	# Red carpet from Limo (z=+4.6) through Main Doors (z=-5.0) to Elevator Lobby (z=-11.0)
	_add_box(self, Vector3(3.6, 0.04, 15.8), Vector3(0.0, 0.03, -3.2), m_carpet, false)
	_add_box(self, Vector3(0.14, 0.05, 15.8), Vector3(-1.82, 0.035, -3.2), m_gold, false)
	_add_box(self, Vector3(0.14, 0.05, 15.8), Vector3( 1.82, 0.035, -3.2), m_gold, false)

	# Grand Casino Facade at z = -5.0 (leaving 3.6m wide x 3.6m tall doorway opening at x in [-1.8, 1.8])
	_add_box(self, Vector3(11.0, 8.0, 0.8), Vector3(-7.3, 4.0, -5.0), m_wall, true)
	_add_box(self, Vector3(11.0, 8.0, 0.8), Vector3( 7.3, 4.0, -5.0), m_wall, true)
	_add_box(self, Vector3(4.0, 4.4, 0.8), Vector3(0.0, 5.8, -5.0), m_wall, true)
	# Decorative marquee canopy + neon strips
	_add_box(self, Vector3(9.6, 0.65, 2.8), Vector3(0.0, 4.15, -3.6), m_wall, true)
	_add_box(self, Vector3(9.7, 0.14, 0.14), Vector3(0.0, 4.48, -2.22), m_neon_gold, false)
	_add_box(self, Vector3(9.7, 0.14, 0.14), Vector3(0.0, 3.84, -2.22), m_neon_pink, false)

	# 4 Grand Entry Pillars
	for px in [-3.4, 3.4, -7.2, 7.2]:
		_add_box(self, Vector3(0.85, 7.4, 0.85), Vector3(px, 3.7, -3.4), m_pillar, true)
		_add_box(self, Vector3(1.05, 0.35, 1.05), Vector3(px, 0.18, -3.4), m_gold, false)

	# Marquee Title Sign
	var title_lbl := Label3D.new()
	title_lbl.font = UiFonts.main_font()
	title_lbl.font_size = 76
	title_lbl.pixel_size = 0.007
	title_lbl.modulate = Color("#FFD23F")
	title_lbl.outline_size = 10
	title_lbl.outline_modulate = Color("#0F0C18")
	title_lbl.position = Vector3(0.0, 5.45, -2.1)
	title_lbl.text = tr("entrance.casino_sign")
	add_child(title_lbl)

	# Sliding Double Main Entrance Doors at z = -5.0
	_door_l = Node3D.new()
	_door_l.position = Vector3(-0.90, 0.0, -5.0)
	add_child(_door_l)
	_add_box(_door_l, Vector3(1.76, 3.55, 0.16), Vector3(0.0, 1.78, 0.0), m_door_glass, false)
	_add_box(_door_l, Vector3(1.80, 0.14, 0.20), Vector3(0.0, 0.08, 0.0), m_gold, false)
	_add_box(_door_l, Vector3(0.10, 0.85, 0.22), Vector3(0.72, 1.45, 0.0), m_gold, false)
	var dsl := StaticBody3D.new(); dsl.collision_layer = 1; dsl.collision_mask = 0
	_door_col_l = CollisionShape3D.new()
	var dbl := BoxShape3D.new(); dbl.size = Vector3(1.78, 3.55, 0.24)
	_door_col_l.shape = dbl; _door_col_l.position = Vector3(0.0, 1.78, 0.0)
	dsl.add_child(_door_col_l); _door_l.add_child(dsl)

	_door_r = Node3D.new()
	_door_r.position = Vector3(0.90, 0.0, -5.0)
	add_child(_door_r)
	_add_box(_door_r, Vector3(1.76, 3.55, 0.16), Vector3(0.0, 1.78, 0.0), m_door_glass, false)
	_add_box(_door_r, Vector3(1.80, 0.14, 0.20), Vector3(0.0, 0.08, 0.0), m_gold, false)
	_add_box(_door_r, Vector3(0.10, 0.85, 0.22), Vector3(-0.72, 1.45, 0.0), m_gold, false)
	var dsr := StaticBody3D.new(); dsr.collision_layer = 1; dsr.collision_mask = 0
	_door_col_r = CollisionShape3D.new()
	var dbr := BoxShape3D.new(); dbr.size = Vector3(1.78, 3.55, 0.24)
	_door_col_r.shape = dbr; _door_col_r.position = Vector3(0.0, 1.78, 0.0)
	dsr.add_child(_door_col_r); _door_r.add_child(dsr)

	# Door interact trigger (opens main doors)
	var door_anchor := Node3D.new()
	door_anchor.position = Vector3(0.0, 1.5, -4.6)
	add_child(door_anchor)
	InteractProxy.attach(door_anchor, Vector3(3.6, 3.2, 1.4), "entrance.main_doors", func(_p):
		_open_main_doors()
	)

	# Foyer interior behind Main Doors (z from -5.2 to -11.5) leading to the Elevator Doors!
	_add_box(self, Vector3(9.6, 0.05, 6.6), Vector3(0.0, 0.025, -8.3), m_foyer_floor, false)
	_add_box(self, Vector3(9.8, 0.3, 6.8), Vector3(0.0, 4.4, -8.3), m_wall, true)
	_add_box(self, Vector3(0.5, 4.5, 6.8), Vector3(-4.8, 2.25, -8.3), m_wall, true)
	_add_box(self, Vector3(0.5, 4.5, 6.8), Vector3( 4.8, 2.25, -8.3), m_wall, true)
	_add_box(self, Vector3(9.8, 4.5, 0.5), Vector3(0.0, 2.25, -11.6), m_wall, true)

	# Elevator entrance doors at back of foyer (z = -11.2)
	var elev_portal := _add_box(self, Vector3(2.8, 3.1, 0.24), Vector3(0.0, 1.55, -11.2), m_elev_metal, true)
	_add_box(self, Vector3(3.1, 0.20, 0.30), Vector3(0.0, 3.15, -11.15), m_neon_gold, false)
	_elev_sign = Label3D.new()
	_elev_sign.font = UiFonts.main_font()
	_elev_sign.font_size = 52
	_elev_sign.pixel_size = 0.004
	_elev_sign.modulate = Color("#FFD23F")
	_elev_sign.outline_size = 8
	_elev_sign.outline_modulate = Color("#0F0C18")
	_elev_sign.position = Vector3(0.0, 3.55, -10.95)
	_elev_sign.text = tr("entrance.elevator_portal")
	add_child(_elev_sign)

	InteractProxy.attach(elev_portal, Vector3(3.0, 3.2, 0.9), "entrance.enter_elevator", func(_p):
		if GameState.entrance_mode != "arrive":
			if hud != null:
				hud.show_toast(tr("entrance.board_limo_instead"))
			return
		Audio.play_sfx("door")
		Net.request_travel_ready("entrance_to_elevator")
	)

	# Perimeter invisible walls around plaza (closed flush against facade at x=±12.8 plus north wall)
	ColliderUtil.add_box_collider(self, Vector3(36.0, 10.0, 0.8), Vector3(0.0, 5.0, 12.2), 1, "PlazaWallS")
	ColliderUtil.add_box_collider(self, Vector3(36.0, 10.0, 0.8), Vector3(0.0, 5.0, -13.0), 1, "PlazaWallN")
	ColliderUtil.add_box_collider(self, Vector3(1.6, 10.0, 28.0), Vector3(-13.4, 5.0, 0.0), 1, "PlazaWallW")
	ColliderUtil.add_box_collider(self, Vector3(1.6, 10.0, 28.0), Vector3( 13.4, 5.0, 0.0), 1, "PlazaWallE")

	# Auto-open main doors if returning from casino
	if GameState.entrance_mode != "arrive":
		_open_main_doors(false)

func _open_main_doors(animated: bool = true) -> void:
	if _main_doors_open:
		return
	_main_doors_open = true
	if _door_col_l != null: _door_col_l.disabled = true
	if _door_col_r != null: _door_col_r.disabled = true
	if animated:
		Audio.play_sfx("door")
		var tw := create_tween()
		tw.tween_property(_door_l, "position:x", -2.55, 0.55).set_trans(Tween.TRANS_SINE)
		tw.parallel().tween_property(_door_r, "position:x", 2.55, 0.55).set_trans(Tween.TRANS_SINE)
	else:
		_door_l.position.x = -2.55
		_door_r.position.x = 2.55

func _build_limo() -> void:
	_limo = LimoVehicle.new()
	_limo.position = Vector3(0.0, 0.04, 7.2)
	_limo.rotation.y = PI # Door on +Z local faces -Z (toward the Casino Main Doors!)
	add_child(_limo)
	# Door open on return so players can immediately board; open on arrive too (just stepped out)
	_limo.set_door_open(true, false)
	_limo.setup_boarding(_on_limo_interact, "entrance.limo_board")
	if GameState.entrance_mode == "arrive":
		_limo.set_sign_text(tr("lobby.limo"))
	else:
		_limo.set_sign_text(tr("entrance.limo_return_sign"))

func _on_limo_interact(p: Node) -> void:
	if _limo == null or _limo.is_departing:
		return
	if GameState.entrance_mode == "arrive":
		if hud != null:
			hud.show_toast(tr("entrance.go_inside_first"))
		return
	if p == player and player != null and not player.is_seated:
		Audio.play_sfx("door", 0.0)
		var seat_idx := _seated_peers.size() % 6
		if _seated_peers.has(GameState.local_peer_id):
			seat_idx = int(_seated_peers[GameState.local_peer_id])
		player.enter_limo_seat(_limo.get_seat_node(seat_idx), _limo.get_exit_world_pos(), func():
			Net.request_limo_seat("entrance_limo", false)
		)
		if hud != null:
			hud.show_toast(tr("lobby.limo_seated_hint"))
		Net.request_limo_seat("entrance_limo", true)

func _on_limo_seats_changed(zone: String, seated_peers: Dictionary, total: int) -> void:
	if zone != "entrance_limo" or _limo == null:
		return
	_seated_peers = seated_peers.duplicate(true)
	var cnt := _seated_peers.size()
	if cnt > 0:
		_limo.set_sign_text("%s\n%s %d/%d" % [tr("entrance.limo_return_sign"), tr("lobby.limo_waiting"), cnt, total])
	else:
		_limo.set_sign_text(tr("entrance.limo_return_sign"))
	if player != null and player.is_seated and _seated_peers.has(GameState.local_peer_id):
		player._seat_node = _limo.get_seat_node(int(_seated_peers[GameState.local_peer_id]))
	for pid in _remote_avatars.keys():
		var av: PuppetAvatar = _remote_avatars[pid]
		if av != null:
			var is_in := _seated_peers.has(int(pid))
			av.set_seated(is_in)
			if is_in:
				var sn := _limo.get_seat_node(int(_seated_peers[int(pid)]))
				av.global_position = sn.global_position
				av.global_rotation.y = sn.global_rotation.y

func _on_limo_departing(zone: String, next_phase: String) -> void:
	if zone != "entrance_limo" or _limo == null:
		return
	if player != null:
		player.seat_locked = true
	if hud != null:
		if next_phase == "burial_pit":
			hud.show_toast(tr("entrance.failed_departing"))
		else:
			hud.show_toast(tr("lobby.limo_departing"))
	_limo.play_drive_off(Callable())

func _on_phase_changed(new_phase: String) -> void:
	if (new_phase == "summary" or new_phase == "punishment") and _limo != null:
		# Dim gracefully behind the HUD summary modal instead of staying pitch black
		_limo.clear_fade(0.65, 0.35)

func _on_ready_state(ready_count: int, total: int, countdown: float) -> void:
	if _elev_sign != null:
		if ready_count > 0:
			var extra := " (%.0fs)" % ceil(countdown) if countdown > 0.0 else ""
			_elev_sign.text = "%s\n%s %d/%d%s" % [tr("entrance.elevator_portal"), tr("hud.waiting_players"), ready_count, total, extra]
		else:
			_elev_sign.text = tr("entrance.elevator_portal")

func _spawn_player_and_hud() -> void:
	var p_sc: PackedScene = load("res://player/player.tscn")
	if p_sc != null:
		player = p_sc.instantiate() as PlayerController
		if GameState.entrance_mode == "arrive":
			# Stepped out of the limo facing the Casino Main Doors (-Z)
			player.position = Vector3(0.0, 0.2, 4.4)
			player.rotation.y = 0.0
		elif GameState.entrance_mode == "return_early":
			# Exited elevator inside foyer, facing Main Doors & Limo (+Z)
			player.position = Vector3(0.0, 0.2, -9.2)
			player.rotation.y = PI
		else:
			# Timer expired: teleported right outside the Casino Main Doors facing Limo (+Z)
			player.position = Vector3(0.0, 0.2, -2.5)
			player.rotation.y = PI
		add_child(player)
	var h_sc: PackedScene = load("res://ui/hud.tscn")
	if h_sc != null:
		hud = h_sc.instantiate() as GameHUD
		add_child(hud)
	if player != null and hud != null:
		player.hover_changed.connect(hud.set_hover)

func _process(_delta: float) -> void:
	# Auto-slide main doors open when player walks close to them
	if not _main_doors_open and player != null:
		if absf(player.global_position.x) < 2.6 and absf(player.global_position.z - (-5.0)) < 3.0:
			_open_main_doors(true)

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
		av.visible = str(pinfo.get("phase", "")) == "casino_entrance"
		av.set_collider_enabled(av.visible)

func _on_remote_pose(pid: int, pos: Vector3, rot_y: float, p_phase: String) -> void:
	if pid == GameState.local_peer_id:
		return
	var av: PuppetAvatar = _remote_avatars.get(pid, null)
	if av != null:
		av.visible = (p_phase == "casino_entrance")
		av.set_collider_enabled(av.visible)
		if av.visible and not _seated_peers.has(pid):
			av.push_remote_pose(pos, rot_y)
