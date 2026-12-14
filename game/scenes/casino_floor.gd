extends Node3D

var player: PlayerController
var hud: GameHUD
var machines_by_id: Dictionary = {}
var _remote_avatars: Dictionary = {}
var _hall_root: Node3D
var _built_seed: String = ""

const CARPET_SHADER := """
shader_type spatial;
render_mode specular_schlick_ggx;
void fragment() {
	vec2 uv = UV * 24.0;
	vec2 cell = fract(uv) - 0.5;
	float d = abs(cell.x) + abs(cell.y);
	vec3 base_col = vec3(0.14, 0.08, 0.24);
	vec3 diamond = vec3(0.26, 0.12, 0.42);
	vec3 gold = vec3(0.85, 0.65, 0.18);
	vec3 col = mix(base_col, diamond, smoothstep(0.36, 0.32, d));
	float ring = smoothstep(0.03, 0.0, abs(d - 0.35));
	col = mix(col, gold, ring * 0.55);
	ALBEDO = col;
	ROUGHNESS = 0.90;
	SPECULAR = 0.20;
}
"""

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
	_sync_remote_avatars()

func _build_environment() -> void:
	var we := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("#120D1F")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#463566")
	env.ambient_light_energy = 0.72
	env.fog_enabled = true
	env.fog_light_color = Color("#1D1430")
	env.fog_density = 0.008
	we.environment = env
	add_child(we)

	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.light_color = Color("#FFE6C8")
	sun.light_energy = 0.95
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 16.0
	sun.rotation_degrees = Vector3(-65.0, 22.0, 0.0)
	add_child(sun)

func rebuild_floor() -> void:
	for c in _hall_root.get_children():
		c.queue_free()
	machines_by_id.clear()

	if GameState.floor_layout.is_empty():
		GameState.floor_layout = FloorLayout.generate(GameState.day_seed if not GameState.day_seed.is_empty() else "D1-LOCAL", maxi(1, GameState.players.size()))
	_built_seed = GameState.day_seed

	var rw: float = float(GameState.floor_layout.get("room_width", 42.0))
	var rd: float = float(GameState.floor_layout.get("room_depth", 42.0))
	var rh: float = 7.2

	# Carpeted floor with lightweight procedural shader
	var floor_sb := StaticBody3D.new()
	var fcs := CollisionShape3D.new()
	var fbs := BoxShape3D.new(); fbs.size = Vector3(rw + 2.0, 0.4, rd + 2.0)
	fcs.shape = fbs; fcs.position = Vector3(0, -0.2, 0)
	floor_sb.add_child(fcs)
	var fmi := MeshInstance3D.new()
	var fpm := PlaneMesh.new(); fpm.size = Vector2(rw, rd)
	fmi.mesh = fpm
	var sh := Shader.new(); sh.code = CARPET_SHADER
	var smat := ShaderMaterial.new(); smat.shader = sh
	fmi.material_override = smat
	floor_sb.add_child(fmi)
	_hall_root.add_child(floor_sb)

	# Ceiling + 4 Perimeter Walls
	var wall_mat := StandardMaterial3D.new()
	wall_mat.albedo_color = Color("#241938")
	wall_mat.roughness = 0.85
	wall_mat.metallic_specular = 0.25
	var walls_sb := StaticBody3D.new()
	for wspec in [
		[Vector3(0, rh, 0), Vector3(rw, 0.3, rd)],
		[Vector3(0, rh * 0.5, -rd * 0.5), Vector3(rw, rh, 0.4)],
		[Vector3(0, rh * 0.5, rd * 0.5), Vector3(rw, rh, 0.4)],
		[Vector3(-rw * 0.5, rh * 0.5, 0), Vector3(0.4, rh, rd)],
		[Vector3(rw * 0.5, rh * 0.5, 0), Vector3(0.4, rh, rd)],
	]:
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new(); bs.size = wspec[1]
		cs.shape = bs; cs.position = wspec[0]
		walls_sb.add_child(cs)
		var mi := MeshInstance3D.new()
		var bm := BoxMesh.new(); bm.size = wspec[1]
		mi.mesh = bm; mi.position = wspec[0]; mi.material_override = wall_mat
		walls_sb.add_child(mi)
	_hall_root.add_child(walls_sb)

	# Batched ceiling neon globes (MultiMesh = 1 draw call!) + <= 6 non-shadow OmniLights
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	var bmesh := SphereMesh.new(); bmesh.radius = 0.26; bmesh.height = 0.52; bmesh.radial_segments = 8; bmesh.rings = 4
	var bmat := StandardMaterial3D.new(); bmat.albedo_color = Color("#FFE082"); bmat.emission_enabled = true; bmat.emission = Color("#FFD23F"); bmat.emission_energy_multiplier = 1.6
	bmesh.material = bmat
	mm.mesh = bmesh
	var lamp_pts: Array[Vector3] = []
	for gx in [-10.0, 0.0, 10.0]:
		for gz in [-9.0, 3.0]:
			lamp_pts.append(Vector3(gx, rh - 0.55, gz))
			var ol := OmniLight3D.new()
			ol.position = Vector3(gx, rh - 1.2, gz)
			ol.light_color = Color("#FFE2B8") if int(abs(gx)) == 0 else Color("#D4A5FF")
			ol.light_energy = 2.1
			ol.omni_range = 19.0
			ol.shadow_enabled = false
			_hall_root.add_child(ol)
	mm.instance_count = lamp_pts.size()
	for i in range(lamp_pts.size()):
		mm.set_instance_transform(i, Transform3D(Basis.IDENTITY, lamp_pts[i]))
	var mmi := MultiMeshInstance3D.new(); mmi.multimesh = mm
	_hall_root.add_child(mmi)

	# Exit door (Cash Out Early) at +Z wall near elevator entrance
	var exit_door := MeshInstance3D.new()
	var edm := BoxMesh.new(); edm.size = Vector3(2.6, 3.2, 0.22)
	exit_door.mesh = edm
	exit_door.position = Vector3(0.0, 1.6, rd * 0.5 - 0.35)
	var edmat := StandardMaterial3D.new(); edmat.albedo_color = Color("#3EE06B"); edmat.emission_enabled = true; edmat.emission = Color("#3EE06B"); edmat.emission_energy_multiplier = 0.65
	exit_door.material_override = edmat
	var elbl := Label3D.new()
	elbl.text = tr("casino.exit_door")
	elbl.font = UiFonts.main_font()
	elbl.font_size = 52
	elbl.pixel_size = 0.004
	elbl.position = Vector3(0, 1.9, -0.20)
	elbl.rotation.y = PI
	exit_door.add_child(elbl)
	InteractProxy.attach(exit_door, Vector3(2.8, 3.2, 0.5), "casino.exit_door", func(_p):
		Audio.play_sfx("door")
		Net.request_lobby_action("early_exit")
	)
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
	if _built_seed != GameState.day_seed and not GameState.day_seed.is_empty():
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
		av.apply_appearance(Color(str(pinfo.get("color", "#4CC9F0"))), str(pinfo.get("hat", "none")))
		av.visible = str(pinfo.get("phase", "")) == "casino"

func _on_remote_pose(pid: int, pos: Vector3, rot_y: float, p_phase: String) -> void:
	if pid == GameState.local_peer_id:
		return
	var av: PuppetAvatar = _remote_avatars.get(pid, null)
	if av != null:
		av.visible = (p_phase == "casino")
		if av.visible:
			av.push_remote_pose(pos, rot_y)
