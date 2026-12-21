extends Node3D

var player: PlayerController
var hud: GameHUD
var machines_by_id: Dictionary = {}
var _remote_avatars: Dictionary = {}
var _hall_root: Node3D
var _world_env: WorldEnvironment
var _sun: DirectionalLight3D
var _fill_light: DirectionalLight3D
var _exit_door_lbl: Label3D
var _exit_door_mat: StandardMaterial3D
var _exit_door_proxy: InteractProxy
var _exit_ready_count: int = 0
var _exit_ready_total: int = 1
var _built_seed: String = ""
var _built_floor: int = -1

func _ready() -> void:
	GameState.phase = "casino"
	_build_environment()
	_hall_root = Node3D.new()
	add_child(_hall_root)
	rebuild_floor()
	_spawn_player_and_hud()
	if Net.has_signal("remote_pose_received"):
		Net.remote_pose_received.connect(_on_remote_pose)
	if Net.has_signal("players_changed"):
		Net.players_changed.connect(_sync_remote_avatars)
	if Net.has_signal("round_started"):
		Net.round_started.connect(_on_round_started)
	if Net.has_signal("round_stepped"):
		Net.round_stepped.connect(_on_round_stepped)
	if Net.has_signal("round_ended"):
		Net.round_ended.connect(_on_round_ended)
	if Net.has_signal("bet_rejected"):
		Net.bet_rejected.connect(_on_bet_rejected)
	if Net.has_signal("ready_state_changed"):
		Net.ready_state_changed.connect(_on_ready_state)
	GameState.state_changed.connect(_refresh_exit_door)
	I18n.locale_changed.connect(func(_l): _refresh_exit_door())
	_sync_remote_avatars()

func _build_environment() -> void:
	_world_env = WorldEnvironment.new()
	var env := Environment.new()
	FloorThemes.apply_environment_theme(env, GameState.floor_num)
	_world_env.environment = env
	add_child(_world_env)

	var t := FloorThemes.get_theme(GameState.floor_num)
	_sun = DirectionalLight3D.new()
	_sun.name = "Sun"
	_sun.light_color = t["sun_color"]
	_sun.light_energy = float(t["sun_energy"])
	_sun.shadow_enabled = true
	_sun.directional_shadow_max_distance = 18.0
	_sun.rotation_degrees = Vector3(-62.0, 24.0, 0.0)
	add_child(_sun)

	# Secondary opposite-angle fill light (non-shadow) so back-facing machines & corners stay evenly lit
	_fill_light = DirectionalLight3D.new()
	_fill_light.name = "FillLight"
	_fill_light.light_color = t["chandelier_primary"]
	_fill_light.light_energy = 0.62
	_fill_light.shadow_enabled = false
	_fill_light.rotation_degrees = Vector3(-42.0, -156.0, 0.0)
	add_child(_fill_light)

func rebuild_floor() -> void:
	for c in _hall_root.get_children():
		c.queue_free()
	machines_by_id.clear()

	if GameState.floor_layout.is_empty() or int(GameState.floor_layout.get("floor", 1)) != GameState.floor_num:
		GameState.floor_layout = FloorLayout.generate(
			GameState.day_seed if not GameState.day_seed.is_empty() else "D1-LOCAL",
			maxi(1, GameState.players.size()),
			GameState.floor_num
		)
	_built_seed = GameState.day_seed
	_built_floor = GameState.floor_num

	var t := FloorThemes.get_theme(GameState.floor_num)
	if _world_env != null and _world_env.environment != null:
		FloorThemes.apply_environment_theme(_world_env.environment, GameState.floor_num)
	if _sun != null:
		_sun.light_color = t["sun_color"]
		_sun.light_energy = float(t["sun_energy"])
	if _fill_light != null:
		_fill_light.light_color = t["chandelier_primary"]

	if GameState.item_manager != null:
		# Clear old-floor deployed holy statues so freed nodes never remain as invisible ghost auras
		for st in GameState.item_manager.holy_statues:
			var n := st.get("node", null) as Node
			if is_instance_valid(n):
				n.queue_free()
		GameState.item_manager.holy_statues.clear()
		GameState.item_manager.configure(GameState.day_seed, GameState.body_effects, _hall_root)

	var rw: float = float(GameState.floor_layout.get("room_width", 42.0))
	var rd: float = float(GameState.floor_layout.get("room_depth", 42.0))
	var rh: float = 7.2

	# Carpeted floor using FloorThemes per-floor shader
	var floor_sb := StaticBody3D.new()
	var fcs := CollisionShape3D.new()
	var fbs := BoxShape3D.new(); fbs.size = Vector3(rw + 2.0, 0.4, rd + 2.0)
	fcs.shape = fbs; fcs.position = Vector3(0, -0.2, 0)
	floor_sb.add_child(fcs)
	var fmi := MeshInstance3D.new()
	var fpm := PlaneMesh.new(); fpm.size = Vector2(rw, rd)
	fmi.mesh = fpm
	fmi.material_override = FloorThemes.build_carpet_material(GameState.floor_num)
	floor_sb.add_child(fmi)
	_hall_root.add_child(floor_sb)

	# Ceiling + 4 Perimeter Walls
	var wall_mat := StandardMaterial3D.new()
	wall_mat.albedo_color = t["wall_color"]
	wall_mat.roughness = 0.85
	wall_mat.metallic_specular = 0.25
	var ceil_mat := StandardMaterial3D.new()
	ceil_mat.albedo_color = t["ceiling_color"]
	ceil_mat.roughness = 0.90

	var walls_sb := StaticBody3D.new()
	var wall_specs := [
		[Vector3(0, rh, 0), Vector3(rw, 0.3, rd), true],
		[Vector3(0, rh * 0.5, -rd * 0.5), Vector3(rw, rh, 0.4), false],
		[Vector3(0, rh * 0.5, rd * 0.5), Vector3(rw, rh, 0.4), false],
		[Vector3(-rw * 0.5, rh * 0.5, 0), Vector3(0.4, rh, rd), false],
		[Vector3(rw * 0.5, rh * 0.5, 0), Vector3(0.4, rh, rd), false],
	]
	for wspec in wall_specs:
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new(); bs.size = wspec[1]
		cs.shape = bs; cs.position = wspec[0]
		walls_sb.add_child(cs)
		var mi := MeshInstance3D.new()
		var bm := BoxMesh.new(); bm.size = wspec[1]
		mi.mesh = bm; mi.position = wspec[0]
		mi.material_override = ceil_mat if bool(wspec[2]) else wall_mat
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		walls_sb.add_child(mi)
	_hall_root.add_child(walls_sb)

	# Batched ceiling neon globes (MultiMesh = 1 draw call!) + full 3x3 hall-coverage non-shadow OmniLights
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	var bmesh := SphereMesh.new(); bmesh.radius = 0.30; bmesh.height = 0.60; bmesh.radial_segments = 8; bmesh.rings = 4
	var bmat := StandardMaterial3D.new()
	bmat.albedo_color = t["accent_color"]
	bmat.emission_enabled = true
	bmat.emission = t["accent_color"]
	bmat.emission_energy_multiplier = 2.0
	bmesh.material = bmat
	mm.mesh = bmesh
	var lamp_pts: Array[Vector3] = []
	var hx := rw * 0.31
	var hz := rd * 0.31
	var light_range := maxf(rw, rd) * 0.62
	for gx in [-hx, 0.0, hx]:
		for gz in [-hz, 0.0, hz]:
			lamp_pts.append(Vector3(gx, rh - 0.55, gz))
			var ol := OmniLight3D.new()
			ol.position = Vector3(gx, rh - 1.35, gz)
			ol.light_color = t["chandelier_primary"] if (absf(gx) < 0.5 or absf(gz) < 0.5) else t["chandelier_secondary"]
			ol.light_energy = float(t["chandelier_energy"])
			ol.omni_range = light_range
			ol.omni_attenuation = 0.65
			ol.shadow_enabled = false
			_hall_root.add_child(ol)
	mm.instance_count = lamp_pts.size()
	for i in range(lamp_pts.size()):
		mm.set_instance_transform(i, Transform3D(Basis.IDENTITY, lamp_pts[i]))
	var mmi := MultiMeshInstance3D.new(); mmi.multimesh = mm
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_hall_root.add_child(mmi)

	# Perimeter emissive wall neon trim strips so outer walls & corners stay vibrant
	var trim_mat := StandardMaterial3D.new()
	trim_mat.albedo_color = t["trim_color"]
	trim_mat.emission_enabled = true
	trim_mat.emission = t["trim_color"]
	trim_mat.emission_energy_multiplier = 1.4
	var trim_specs := [
		[Vector3(0.0, rh - 0.85, -rd * 0.5 + 0.24), Vector3(rw - 1.2, 0.16, 0.10)],
		[Vector3(0.0, rh - 0.85, rd * 0.5 - 0.24), Vector3(rw - 1.2, 0.16, 0.10)],
		[Vector3(-rw * 0.5 + 0.24, rh - 0.85, 0.0), Vector3(0.10, 0.16, rd - 1.2)],
		[Vector3(rw * 0.5 - 0.24, rh - 0.85, 0.0), Vector3(0.10, 0.16, rd - 1.2)],
	]
	for ts in trim_specs:
		var tmi := MeshInstance3D.new()
		var tbm := BoxMesh.new(); tbm.size = ts[1]
		tmi.mesh = tbm
		tmi.position = ts[0]
		tmi.material_override = trim_mat
		tmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_hall_root.add_child(tmi)

	# Elevator door (Switch Floor when quota not met; Cash Out Early when quota met)
	var exit_door := MeshInstance3D.new()
	var edm := BoxMesh.new(); edm.size = Vector3(2.6, 3.2, 0.22)
	exit_door.mesh = edm
	exit_door.position = Vector3(0.0, 1.6, rd * 0.5 - 0.35)
	exit_door.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_exit_door_mat = StandardMaterial3D.new()
	_exit_door_mat.emission_enabled = true
	_exit_door_mat.emission_energy_multiplier = 0.65
	exit_door.material_override = _exit_door_mat
	_exit_door_lbl = Label3D.new()
	_exit_door_lbl.font = UiFonts.main_font()
	_exit_door_lbl.font_size = 48
	_exit_door_lbl.pixel_size = 0.004
	_exit_door_lbl.position = Vector3(0, 1.25, -0.20)
	_exit_door_lbl.rotation.y = PI
	exit_door.add_child(_exit_door_lbl)
	_exit_door_proxy = InteractProxy.attach(exit_door, Vector3(2.8, 3.2, 0.5), "casino.elevator_switch_door", func(_p):
		Audio.play_sfx("door")
		if not GameState.is_quota_met() and GameState.bank > 0 and hud != null:
			hud.show_toast(tr("elevator.cannot_leave_early"))
		Net.request_travel_ready("casino_exit")
	)
	_refresh_exit_door()
	_hall_root.add_child(exit_door)

	# Spawn all seeded back-to-back machines
	var list: Array = GameState.floor_layout.get("machines", [])
	for spec in list:
		var m := CasinoMachine.new()
		m.setup(str(spec["id"]), str(spec["game"]), int(spec.get("copy", 1)))
		m.position = Vector3(float(spec["x"]), 0.0, float(spec["z"]))
		m.rotation.y = float(spec["rot_y"])
		_hall_root.add_child(m)
		machines_by_id[str(spec["id"])] = m

func _refresh_exit_door() -> void:
	var met := GameState.is_quota_met()
	var key := "casino.exit_door" if met else "casino.elevator_switch_door"
	var col := Color("#3EE06B") if met else Color("#38BDF8")
	if _exit_door_lbl != null and is_instance_valid(_exit_door_lbl):
		if _exit_ready_count > 0 and _exit_ready_total > 1:
			_exit_door_lbl.text = "%s\n(%d / %d)" % [tr(key), _exit_ready_count, _exit_ready_total]
		else:
			_exit_door_lbl.text = tr(key)
	if _exit_door_mat != null:
		_exit_door_mat.albedo_color = col
		_exit_door_mat.emission = col
	if _exit_door_proxy != null and is_instance_valid(_exit_door_proxy):
		_exit_door_proxy.label_key = key

func _on_ready_state(ready_count: int, total: int, _countdown: float) -> void:
	_exit_ready_count = ready_count
	_exit_ready_total = maxi(1, total)
	_refresh_exit_door()
	if ready_count > 0 and ready_count < total and hud != null:
		hud.show_toast(tr("casino.elevator_waiting") % [ready_count, total])

func find_nearest_machine_id(pos: Vector3, max_dist: float = 7.5) -> String:
	var best_id := ""
	var best_d := max_dist
	for mid in machines_by_id.keys():
		var m := machines_by_id[mid] as Node3D
		if m == null:
			continue
		var d := pos.distance_to(m.global_position)
		if d < best_d:
			best_d = d
			best_id = str(mid)
	return best_id

func _spawn_player_and_hud() -> void:
	var rd: float = float(GameState.floor_layout.get("room_depth", 42.0))
	var p_sc: PackedScene = load("res://player/player.tscn")
	if p_sc != null:
		player = p_sc.instantiate() as PlayerController
		player.position = Vector3(0.0, 0.2, rd * 0.5 - 3.2)
		add_child(player)
	var h_sc: PackedScene = load("res://ui/hud.tscn")
	if h_sc != null:
		hud = h_sc.instantiate() as GameHUD
		add_child(hud)
	if player != null and hud != null:
		player.hover_changed.connect(hud.set_hover)

func _process(delta: float) -> void:
	if GameState.is_authority():
		GameState.tick_timer(delta)
	if GameState.item_manager != null:
		var ppos := player.global_position if player != null else Vector3.ZERO
		GameState.item_manager.tick(delta, true, GameState.to_snapshot, ppos)
	if (_built_seed != GameState.day_seed and not GameState.day_seed.is_empty()) or _built_floor != GameState.floor_num:
		rebuild_floor()

func _on_round_started(mid: String, outcome: Dictionary) -> void:
	var m: CasinoMachine = machines_by_id.get(mid, null)
	if m != null:
		m.play_round_start(outcome)

func _on_round_stepped(mid: String, step_data: Dictionary) -> void:
	var m: CasinoMachine = machines_by_id.get(mid, null)
	if m != null:
		m.play_round_step(step_data)

func _on_round_ended(mid: String, pname: String, net_delta: int, outcome: Dictionary) -> void:
	var m: CasinoMachine = machines_by_id.get(mid, null)
	if m != null:
		m.play_round_end(pname, net_delta, outcome)

func _on_bet_rejected(mid: String, reason_key: String) -> void:
	var m: CasinoMachine = machines_by_id.get(mid, null)
	if m != null:
		m.show_keypad_error(tr(reason_key))
	if hud != null:
		hud.show_toast(tr(reason_key))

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
		av.visible = str(pinfo.get("phase", "")) == "casino"
		av.set_collider_enabled(av.visible)

func _on_remote_pose(pid: int, pos: Vector3, rot_y: float, p_phase: String) -> void:
	if pid == GameState.local_peer_id:
		return
	var av: PuppetAvatar = _remote_avatars.get(pid, null)
	if av != null:
		av.visible = (p_phase == "casino")
		av.set_collider_enabled(av.visible)
		if av.visible:
			av.push_remote_pose(pos, rot_y)
