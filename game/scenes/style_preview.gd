extends Node3D

var cam: Camera3D
var fp_hands: Node3D
var env_node: WorldEnvironment
var sun: DirectionalLight3D

func _ready() -> void:
	GameState.phase = "style_preview"
	_build_environment()
	_build_camera_and_hands()
	_build_keypad_showcase()
	_build_puppet_showcase()
	_build_roulette_showcase()
	_build_limo_showcase()
	set_camera_view("keypad")

func _build_environment() -> void:
	env_node = WorldEnvironment.new()
	var env := Environment.new()
	var sky := Sky.new()
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color("#3B2B5E")
	sky_mat.sky_horizon_color = Color("#E8927C")
	sky_mat.ground_bottom_color = Color("#241B35")
	sky_mat.ground_horizon_color = Color("#5C4359")
	sky.sky_material = sky_mat
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.72
	env.fog_enabled = true
	env.fog_light_color = Color("#5B4366")
	env.fog_density = 0.008
	env_node.environment = env
	add_child(env_node)

	sun = DirectionalLight3D.new()
	sun.light_color = Color("#FFE6C2")
	sun.light_energy = 1.35
	sun.shadow_enabled = true
	sun.rotation_degrees = Vector3(-42.0, 32.0, 0.0)
	add_child(sun)

	# Stylized floor plane
	var floor_mesh := PlaneMesh.new()
	floor_mesh.size = Vector2(80.0, 80.0)
	var floor_mi := MeshInstance3D.new()
	floor_mi.mesh = floor_mesh
	var fmat := StandardMaterial3D.new()
	fmat.albedo_color = Color("#2A213B")
	fmat.roughness = 0.90
	fmat.metallic_specular = 0.25
	floor_mi.material_override = fmat
	add_child(floor_mi)

func _build_camera_and_hands() -> void:
	cam = Camera3D.new()
	cam.fov = 72.0
	cam.near = 0.05
	cam.far = 120.0
	add_child(cam)
	cam.current = true

	var hands_scene: PackedScene = load("res://assets/models/hands_fp.glb")
	if hands_scene != null:
		fp_hands = hands_scene.instantiate()
		fp_hands.position = Vector3(0.0, -0.34, -0.58)
		fp_hands.rotation_degrees = Vector3(-22.0, 0.0, 0.0)
		fp_hands.scale = Vector3(1.18, 1.18, 1.18)
		cam.add_child(fp_hands)

func _attach_keypad_labels(kp: Node3D) -> void:
	var head := kp.find_child("Head", true, false)
	if head == null:
		return
	var fnt := UiFonts.main_font()
	var num_labels := ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "000"]
	for lbl in num_labels:
		var key_node := head.find_child("Key_" + lbl, true, false)
		if key_node != null:
			var l3d := Label3D.new()
			l3d.text = lbl
			l3d.font = fnt
			l3d.font_size = 44 if lbl != "000" else 30
			l3d.pixel_size = 0.0012
			l3d.modulate = Color("#16121A")
			l3d.outline_size = 0
			l3d.double_sided = false
			l3d.no_depth_test = false
			l3d.position = Vector3(0.0, 0.0, 0.022)
			key_node.add_child(l3d)

	var preset_map := {
		"Preset_MIN": "最小",
		"Preset_QTR": "1/4",
		"Preset_HALF": "1/2",
		"Preset_ALL": "全仓",
	}
	for pname in preset_map.keys():
		var pnode := head.find_child(pname, true, false)
		if pnode != null:
			var l3d := Label3D.new()
			l3d.text = preset_map[pname]
			l3d.font = fnt
			l3d.font_size = 34
			l3d.pixel_size = 0.0012
			l3d.modulate = Color("#1A1318")
			l3d.outline_size = 0
			l3d.double_sided = false
			l3d.no_depth_test = false
			l3d.position = Vector3(0.0, 0.0, 0.023)
			pnode.add_child(l3d)

	var screen_anchor := head.find_child("ScreenAnchor", true, false)
	if screen_anchor != null:
		var limits := Label3D.new()
		limits.text = "最小: $50\n最大: $1,000"
		limits.font = fnt
		limits.font_size = 24
		limits.pixel_size = 0.0011
		limits.modulate = Color("#F5F2F8")
		limits.outline_size = 2
		limits.double_sided = false
		limits.no_depth_test = false
		limits.position = Vector3(0.0, 0.105, 0.004)
		screen_anchor.add_child(limits)

		var amount := Label3D.new()
		amount.text = "$0"
		amount.font = fnt
		amount.font_size = 76
		amount.pixel_size = 0.0013
		amount.modulate = Color("#FF3B47")
		amount.outline_size = 4
		amount.outline_modulate = Color("#3D0B11")
		amount.double_sided = false
		amount.no_depth_test = false
		amount.position = Vector3(0.0, -0.025, 0.004)
		screen_anchor.add_child(amount)

func _build_keypad_showcase() -> void:
	# Station 1 at (0, 0, 0): Keypad with warm dusk casino backdrop
	var kp_scene: PackedScene = load("res://assets/models/keypad.glb")
	if kp_scene != null:
		var kp := kp_scene.instantiate()
		kp.position = Vector3(0.0, 0.0, 0.0)
		add_child(kp)
		_attach_keypad_labels(kp)

	var fill := OmniLight3D.new()
	fill.position = Vector3(0.4, 1.8, 1.2)
	fill.light_color = Color("#FFD7A8")
	fill.light_energy = 1.6
	fill.omni_range = 8.0
	add_child(fill)

func _build_puppet_showcase() -> void:
	# Station 2 at (12, 0, 0): 3 colorful puppet characters with hats
	var p_scene: PackedScene = load("res://assets/models/puppet.glb")
	var hats := [
		load("res://assets/models/hat_top_hat.glb"),
		load("res://assets/models/hat_cap.glb"),
		load("res://assets/models/hat_beanie.glb"),
	]
	var colors := [Color("#EFA3B4"), Color("#4CC9F0"), Color("#FFD23F")]
	for i in range(3):
		if p_scene == null:
			continue
		var p := p_scene.instantiate()
		p.position = Vector3(12.0 + (i - 1) * 1.45, 0.0, 0.0)
		add_child(p)
		_recolor_puppet(p, colors[i])
		var anchor := p.find_child("HatAnchor", true, false)
		if anchor != null and hats[i] != null:
			var h := (hats[i] as PackedScene).instantiate()
			anchor.add_child(h)

	var pl := OmniLight3D.new()
	pl.position = Vector3(12.0, 2.8, 2.5)
	pl.light_color = Color("#FFF0DB")
	pl.light_energy = 2.0
	pl.omni_range = 10.0
	add_child(pl)

func _recolor_puppet(node: Node, col: Color) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh != null:
			for s in range(mi.mesh.get_surface_count()):
				var m := mi.mesh.surface_get_material(s)
				if m != null and m.resource_name == "PuppetBody":
					var dup := m.duplicate() as StandardMaterial3D
					dup.albedo_color = col
					mi.set_surface_override_material(s, dup)
	for c in node.get_children():
		_recolor_puppet(c, col)

func _build_roulette_showcase() -> void:
	# Station 3 at (-12, 0, 0): Roulette + Keypad + BetButton + Dealer Puppet
	var r_scene: PackedScene = load("res://assets/models/roulette.glb")
	var kp_scene: PackedScene = load("res://assets/models/keypad.glb")
	var bb_scene: PackedScene = load("res://assets/models/bet_button.glb")
	var p_scene: PackedScene = load("res://assets/models/puppet.glb")
	if r_scene != null:
		var r := r_scene.instantiate()
		r.position = Vector3(-12.0, 0.0, 0.0)
		add_child(r)

		var kp_anchor := r.find_child("KeypadAnchor", true, false)
		if kp_anchor != null and kp_scene != null:
			var kp := kp_scene.instantiate()
			kp_anchor.add_child(kp)
			_attach_keypad_labels(kp)

		var bb_anchor := r.find_child("BetButtonAnchor", true, false)
		if bb_anchor != null and bb_scene != null:
			var bb := bb_scene.instantiate()
			bb_anchor.add_child(bb)
			var btn := bb.find_child("Btn_Main", true, false)
			if btn != null:
				var l3d := Label3D.new()
				l3d.text = "旋转\n$50"
				l3d.font = UiFonts.main_font()
				l3d.font_size = 34
				l3d.pixel_size = 0.0014
				l3d.modulate = Color("#FFFFFF")
				l3d.outline_size = 6
				l3d.outline_modulate = Color("#0F0C18")
				l3d.position = Vector3(0.0, 0.0, 0.028)
				btn.add_child(l3d)

		var d_anchor := r.find_child("DealerAnchor", true, false)
		if d_anchor != null and p_scene != null:
			var dealer := p_scene.instantiate()
			d_anchor.add_child(dealer)
			_recolor_puppet(dealer, Color("#3B82F6"))

		var s_anchor := r.find_child("SignAnchor", true, false)
		if s_anchor != null:
			var sign_lbl := Label3D.new()
			sign_lbl.text = "轮盘 #1"
			sign_lbl.font = UiFonts.main_font()
			sign_lbl.font_size = 64
			sign_lbl.pixel_size = 0.003
			sign_lbl.modulate = Color("#FFD23F")
			sign_lbl.outline_size = 8
			sign_lbl.outline_modulate = Color("#181224")
			s_anchor.add_child(sign_lbl)

	var rl := OmniLight3D.new()
	rl.position = Vector3(-12.0, 3.2, 1.8)
	rl.light_color = Color("#FFDFB8")
	rl.light_energy = 2.4
	rl.omni_range = 12.0
	add_child(rl)

func _build_limo_showcase() -> void:
	# Station 4 at (0, 0, -16): Stylized Limo on road & grass patch
	var l_scene: PackedScene = load("res://assets/models/limo.glb")
	if l_scene != null:
		var limo := l_scene.instantiate()
		limo.position = Vector3(0.0, 0.0, -16.0)
		add_child(limo)
		var sa := limo.find_child("SignAnchor", true, false)
		if sa != null:
			var lbl := Label3D.new()
			lbl.text = "豪华加长车\n等待玩家 1/4"
			lbl.font = UiFonts.main_font()
			lbl.font_size = 56
			lbl.pixel_size = 0.004
			lbl.modulate = Color("#FFD23F")
			lbl.outline_size = 8
			lbl.outline_modulate = Color("#120E1A")
			sa.add_child(lbl)

	# Stylized grass + asphalt strip under limo
	var road := MeshInstance3D.new()
	var rm := BoxMesh.new()
	rm.size = Vector3(14.0, 0.04, 5.5)
	road.mesh = rm
	road.position = Vector3(0.0, 0.02, -16.0)
	var rmat := StandardMaterial3D.new()
	rmat.albedo_color = Color("#343340")
	rmat.roughness = 0.92
	road.material_override = rmat
	add_child(road)

	var grass := MeshInstance3D.new()
	var gm := BoxMesh.new()
	gm.size = Vector3(18.0, 0.02, 12.0)
	grass.mesh = gm
	grass.position = Vector3(0.0, 0.005, -16.0)
	var gmat := StandardMaterial3D.new()
	gmat.albedo_color = Color("#2FA84F")
	gmat.roughness = 0.90
	grass.material_override = gmat
	add_child(grass)

func set_camera_view(view_name: String) -> void:
	if fp_hands != null:
		fp_hands.visible = (view_name == "keypad")
	match view_name:
		"keypad":
			cam.position = Vector3(0.0, 1.38, 0.78)
			cam.look_at(Vector3(0.0, 1.00, 0.0), Vector3.UP)
		"puppet_front":
			cam.position = Vector3(12.0, 1.25, 3.6)
			cam.look_at(Vector3(12.0, 1.05, 0.0), Vector3.UP)
		"puppet_34":
			cam.position = Vector3(14.5, 1.65, 2.8)
			cam.look_at(Vector3(12.0, 1.00, 0.0), Vector3.UP)
		"roulette":
			cam.position = Vector3(-11.2, 2.05, 3.35)
			cam.look_at(Vector3(-11.9, 1.12, 0.0), Vector3.UP)
		"limo":
			cam.position = Vector3(5.6, 2.45, -10.8)
			cam.look_at(Vector3(0.0, 1.15, -16.0), Vector3.UP)
