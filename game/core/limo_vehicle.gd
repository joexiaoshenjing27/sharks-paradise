class_name LimoVehicle
extends Node3D

## Stylized low-poly stretch limousine with animated swinging side door,
## visible cabin interior with 6 seats, solid exterior colliders, and drive-off cutscene.

var door_open: bool = false
var is_departing: bool = false
var sign_label: Label3D = null
var seats: Array[Node3D] = []

var _door_pivot: Node3D = null
var _door_collider: CollisionShape3D = null
var _board_proxy: InteractProxy = null
var _fade_layer: CanvasLayer = null
var _fade_rect: ColorRect = null
var _fade_tween: Tween = null
var _base_pos: Vector3 = Vector3.ZERO
var _on_board_cb: Callable = Callable()
var _wheels: Array[Node3D] = []

func _ready() -> void:
	_base_pos = position
	_build_limo_geometry()
	_build_colliders()
	_build_seats()
	_build_sign()

func setup_boarding(on_board: Callable, label_key: String = "lobby.limo_board") -> void:
	_on_board_cb = on_board
	if _board_proxy != null:
		_board_proxy.label_key = label_key
		return
	var anchor := Node3D.new()
	anchor.name = "BoardInteractAnchor"
	anchor.position = Vector3(-0.2, 1.25, 1.22)
	add_child(anchor)
	_board_proxy = InteractProxy.attach(anchor, Vector3(1.9, 1.35, 0.45), label_key, func(p):
		if _on_board_cb.is_valid():
			_on_board_cb.call(p)
	)
	if _board_proxy != null and _board_proxy.has_method("set_front_facing"):
		_board_proxy.call("set_front_facing", Vector3(0.0, 0.0, 1.0), 0.25)

func set_door_open(open_now: bool, animated: bool = true) -> void:
	if door_open == open_now and animated:
		return
	door_open = open_now
	if _door_collider != null:
		_door_collider.disabled = open_now
	if _door_pivot == null:
		return
	var target_rot := deg_to_rad(-82.0) if open_now else 0.0
	if animated and is_inside_tree():
		var tw := create_tween()
		tw.tween_property(_door_pivot, "rotation:y", target_rot, 0.48).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	else:
		_door_pivot.rotation.y = target_rot

func get_seat_node(seat_idx: int) -> Node3D:
	if seats.is_empty():
		return self
	return seats[posmod(seat_idx, seats.size())]

func get_exit_world_pos() -> Vector3:
	return to_global(Vector3(-0.2, 0.25, 2.35))

func set_sign_text(txt: String) -> void:
	if sign_label != null:
		sign_label.text = txt

func _play_sfx(sname: String, pitch_var: float = 0.0) -> void:
	if is_inside_tree():
		var au := get_node_or_null("/root/Audio")
		if au != null and au.has_method("play_sfx"):
			au.call("play_sfx", sname, pitch_var)

func play_drive_off(on_done: Callable) -> void:
	if is_departing:
		return
	is_departing = true
	set_door_open(false, true)
	_play_sfx("door", 0.0)
	_ensure_fade_overlay()
	if _fade_tween != null and _fade_tween.is_valid():
		_fade_tween.kill()
	var tw := create_tween()
	_fade_tween = tw
	tw.tween_interval(0.45)
	tw.tween_callback(func():
		_play_sfx("win", -0.25)
	)
	var forward_dir := global_transform.basis.x.normalized()
	tw.tween_property(self, "global_position", global_position + forward_dir * 16.0, 1.25).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN)
	if _fade_rect != null:
		tw.parallel().tween_property(_fade_rect, "color:a", 1.0, 1.10).set_delay(0.15)
	tw.tween_callback(func():
		if on_done.is_valid():
			on_done.call()
	)

func play_arrival_fade_in() -> void:
	_ensure_fade_overlay()
	if _fade_rect != null:
		if _fade_tween != null and _fade_tween.is_valid():
			_fade_tween.kill()
		_fade_rect.color.a = 1.0
		var tw := create_tween()
		_fade_tween = tw
		tw.tween_property(_fade_rect, "color:a", 0.0, 0.65).set_trans(Tween.TRANS_SINE)

func clear_fade(target_alpha: float = 0.0, duration: float = 0.30) -> void:
	if _fade_rect == null or not is_instance_valid(_fade_rect):
		return
	if _fade_tween != null and _fade_tween.is_valid():
		_fade_tween.kill()
	if duration <= 0.01 or not is_inside_tree():
		_fade_rect.color.a = target_alpha
		return
	var tw := create_tween()
	_fade_tween = tw
	tw.tween_property(_fade_rect, "color:a", target_alpha, duration).set_trans(Tween.TRANS_SINE)

func _ensure_fade_overlay() -> void:
	if _fade_layer != null and is_instance_valid(_fade_layer):
		return
	_fade_layer = CanvasLayer.new()
	# Keep below GameHUD (layer 10) and PunishmentOverlay (layer 65) so summary/pause/host-left modals are NEVER hidden!
	_fade_layer.layer = 5
	_fade_rect = ColorRect.new()
	_fade_rect.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_fade_rect.color = Color(0.03, 0.02, 0.06, 0.0)
	_fade_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_fade_layer.add_child(_fade_rect)
	add_child(_fade_layer)

func _make_mat(hex: String, rough: float = 0.55, metal: float = 0.1, emit_hex: String = "", emit_energy: float = 0.0, alpha: float = 1.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(hex)
	m.albedo_color.a = alpha
	m.roughness = rough
	m.metallic = metal
	if alpha < 0.99:
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	if not emit_hex.is_empty():
		m.emission_enabled = true
		m.emission = Color(emit_hex)
		m.emission_energy_multiplier = emit_energy
	return m

func _add_box(parent: Node3D, sz: Vector3, pos: Vector3, mat: Material, rot_deg: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = sz
	mi.mesh = bm
	mi.position = pos
	mi.rotation_degrees = rot_deg
	mi.material_override = mat
	parent.add_child(mi)
	return mi

func _build_limo_geometry() -> void:
	var m_body := _make_mat("#1C1A24", 0.40, 0.18)
	var m_gold := _make_mat("#F5BE32", 0.32, 0.62)
	var m_glass := _make_mat("#4CB5F5", 0.22, 0.12, "", 0.0, 0.42)
	var m_tire := _make_mat("#15141A", 0.88, 0.0)
	var m_rim := _make_mat("#E8ECF2", 0.35, 0.55)
	var m_head := _make_mat("#FFF4C2", 0.25, 0.0, "#FFF2B2", 2.4)
	var m_tail := _make_mat("#FF3B3B", 0.25, 0.0, "#FF3B3B", 2.0)
	var m_leather := _make_mat("#7C1D2E", 0.72, 0.05)
	var m_carpet := _make_mat("#261B38", 0.92, 0.0)
	var m_strip := _make_mat("#FFD23F", 0.2, 0.0, "#FFD23F", 1.8)

	# Floor pan & lower skirt
	_add_box(self, Vector3(7.0, 0.24, 2.24), Vector3(0.0, 0.44, 0.0), m_body)
	_add_box(self, Vector3(3.6, 0.05, 1.98), Vector3(-0.25, 0.57, 0.0), m_carpet)

	# Front hood + engine block (+X)
	_add_box(self, Vector3(1.85, 0.78, 2.20), Vector3(2.58, 0.88, 0.0), m_body)
	# Rear trunk (-X)
	_add_box(self, Vector3(1.45, 0.82, 2.20), Vector3(-2.78, 0.90, 0.0), m_body)
	# Cabin roof
	_add_box(self, Vector3(4.30, 0.16, 2.12), Vector3(-0.20, 2.02, 0.0), m_body)
	# Interior glowing LED roof strip
	_add_box(self, Vector3(3.40, 0.05, 0.14), Vector3(-0.25, 1.92, 0.0), m_strip)
	# Front & rear cabin bulkheads
	_add_box(self, Vector3(0.16, 1.48, 2.10), Vector3(1.68, 1.28, 0.0), m_body)
	_add_box(self, Vector3(0.16, 1.48, 2.10), Vector3(-2.08, 1.28, 0.0), m_body)
	# Far-side cabin wall (-Z)
	_add_box(self, Vector3(3.84, 0.76, 0.14), Vector3(-0.20, 0.92, -1.02), m_body)
	_add_box(self, Vector3(3.84, 0.66, 0.06), Vector3(-0.20, 1.62, -1.02), m_glass)
	# Near-side (+Z) pillars flanking the 1.85m wide passenger door opening (x from -1.12 to +0.72)
	_add_box(self, Vector3(0.96, 1.48, 0.14), Vector3(-1.60, 1.28, 1.02), m_body)
	_add_box(self, Vector3(0.96, 1.48, 0.14), Vector3(1.20, 1.28, 1.02), m_body)

	# Interior plush leather seats along -Z wall (3 seats) and +Z corners / front (3 seats)
	_add_box(self, Vector3(3.40, 0.34, 0.56), Vector3(-0.20, 0.74, -0.68), m_leather)
	_add_box(self, Vector3(3.40, 0.66, 0.16), Vector3(-0.20, 1.12, -0.88), m_leather)
	# Rear-facing bench on front bulkhead & small seats near pillars
	_add_box(self, Vector3(0.54, 0.34, 1.05), Vector3(1.36, 0.74, 0.32), m_leather)
	_add_box(self, Vector3(0.54, 0.34, 1.05), Vector3(-1.74, 0.74, 0.32), m_leather)

	# Swinging Passenger Door on +Z side (hinged at x = +0.72, z = +1.05)
	_door_pivot = Node3D.new()
	_door_pivot.name = "DoorPivot"
	_door_pivot.position = Vector3(0.72, 0.56, 1.04)
	add_child(_door_pivot)
	_add_box(_door_pivot, Vector3(1.84, 0.78, 0.12), Vector3(-0.92, 0.39, 0.0), m_body)
	_add_box(_door_pivot, Vector3(1.70, 0.62, 0.06), Vector3(-0.92, 1.08, 0.0), m_glass)
	_add_box(_door_pivot, Vector3(1.86, 0.08, 0.15), Vector3(-0.92, 0.52, 0.02), m_gold)
	# Gold door handle
	_add_box(_door_pivot, Vector3(0.24, 0.06, 0.08), Vector3(-1.55, 0.64, 0.08), m_gold)

	# Gold trim, grille, bumpers, headlights & taillights
	_add_box(self, Vector3(7.05, 0.08, 0.06), Vector3(0.0, 0.88, -1.12), m_gold)
	_add_box(self, Vector3(0.14, 0.48, 1.32), Vector3(3.52, 0.82, 0.0), m_gold)
	_add_box(self, Vector3(0.24, 0.22, 2.28), Vector3(3.54, 0.50, 0.0), m_gold)
	_add_box(self, Vector3(0.24, 0.22, 2.28), Vector3(-3.54, 0.50, 0.0), m_gold)
	_add_box(self, Vector3(0.10, 0.22, 0.34), Vector3(3.54, 0.94, -0.76), m_head)
	_add_box(self, Vector3(0.10, 0.22, 0.34), Vector3(3.54, 0.94,  0.76), m_head)
	_add_box(self, Vector3(0.10, 0.20, 0.38), Vector3(-3.54, 0.92, -0.76), m_tail)
	_add_box(self, Vector3(0.10, 0.20, 0.38), Vector3(-3.54, 0.92,  0.76), m_tail)

	# 4 chunky wheels
	for wx in [-2.35, 2.35]:
		for wz in [-1.10, 1.10]:
			var w_piv := Node3D.new()
			w_piv.position = Vector3(wx, 0.42, wz)
			add_child(w_piv)
			_wheels.append(w_piv)
			var tm := MeshInstance3D.new()
			var cy := CylinderMesh.new()
			cy.top_radius = 0.42; cy.bottom_radius = 0.42; cy.height = 0.28; cy.radial_segments = 14
			tm.mesh = cy
			tm.rotation_degrees = Vector3(90.0, 0.0, 0.0)
			tm.material_override = m_tire
			w_piv.add_child(tm)
			var rm := MeshInstance3D.new()
			var rcy := CylinderMesh.new()
			rcy.top_radius = 0.24; rcy.bottom_radius = 0.24; rcy.height = 0.30; rcy.radial_segments = 10
			rm.mesh = rcy
			rm.rotation_degrees = Vector3(90.0, 0.0, 0.0)
			rm.material_override = m_rim
			w_piv.add_child(rm)

	# Warm interior cabin light (non-shadow for 60fps)
	var cabin_light := OmniLight3D.new()
	cabin_light.position = Vector3(-0.20, 1.72, 0.0)
	cabin_light.light_color = Color("#FFE3A3")
	cabin_light.light_energy = 1.6
	cabin_light.omni_range = 4.2
	cabin_light.shadow_enabled = false
	add_child(cabin_light)

func _build_colliders() -> void:
	# Solid Layer-1 underbody/floor/chassis so players & basketballs can never clip underneath or walk through floor pan
	ColliderUtil.add_box_collider(self, Vector3(7.0, 0.56, 2.24), Vector3(0.0, 0.28, 0.0), 1, "LimoChassisCol")
	# Interior bench seat colliders so players cannot walk through leather seats when door is open
	ColliderUtil.add_box_collider(self, Vector3(3.40, 0.85, 0.62), Vector3(-0.20, 0.98, -0.70), 1, "LimoBenchBackCol")
	ColliderUtil.add_box_collider(self, Vector3(0.56, 0.65, 1.05), Vector3(1.36, 0.88, 0.32), 1, "LimoBenchFrontCol")
	ColliderUtil.add_box_collider(self, Vector3(0.56, 0.65, 1.05), Vector3(-1.74, 0.88, 0.32), 1, "LimoBenchRearCol")
	# Front hood, rear trunk, roof, far side wall, and pillars
	ColliderUtil.add_box_collider(self, Vector3(1.90, 1.40, 2.26), Vector3(2.58, 0.95, 0.0), 1, "LimoHoodCol")
	ColliderUtil.add_box_collider(self, Vector3(1.50, 1.40, 2.26), Vector3(-2.78, 0.95, 0.0), 1, "LimoTrunkCol")
	ColliderUtil.add_box_collider(self, Vector3(4.30, 0.24, 2.16), Vector3(-0.20, 2.02, 0.0), 1, "LimoRoofCol")
	ColliderUtil.add_box_collider(self, Vector3(3.90, 1.60, 0.20), Vector3(-0.20, 1.25, -1.04), 1, "LimoBackWallCol")
	ColliderUtil.add_box_collider(self, Vector3(0.98, 1.60, 0.20), Vector3(-1.60, 1.25, 1.04), 1, "LimoPillarRearCol")
	ColliderUtil.add_box_collider(self, Vector3(0.98, 1.60, 0.20), Vector3(1.20, 1.25, 1.04), 1, "LimoPillarFrontCol")
	# Door collider (disabled when door is open)
	var dsb := StaticBody3D.new()
	dsb.name = "LimoDoorCol"
	dsb.collision_layer = 1
	dsb.collision_mask = 0
	_door_collider = CollisionShape3D.new()
	var dbx := BoxShape3D.new()
	dbx.size = Vector3(1.86, 1.55, 0.22)
	_door_collider.shape = dbx
	_door_collider.position = Vector3(-0.20, 1.25, 1.04)
	dsb.add_child(_door_collider)
	add_child(dsb)

func _build_seats() -> void:
	# 6 seats inside the limo cabin, all placed on actual leather benches (no floating aisle seat)
	var specs := [
		[Vector3(-1.25, 0.52, -0.58), 0.0],
		[Vector3(-0.45, 0.52, -0.58), 0.0],
		[Vector3( 0.35, 0.52, -0.58), 0.0],
		[Vector3( 1.05, 0.52, -0.58), 0.0],
		[Vector3( 1.28, 0.52,  0.30), -PI * 0.5],
		[Vector3(-1.66, 0.52,  0.30),  PI * 0.5],
	]
	for i in range(specs.size()):
		var sn := Node3D.new()
		sn.name = "Seat_%d" % i
		sn.position = specs[i][0]
		sn.rotation.y = float(specs[i][1])
		add_child(sn)
		seats.append(sn)

func _build_sign() -> void:
	sign_label = Label3D.new()
	sign_label.font = UiFonts.main_font()
	sign_label.font_size = 54
	sign_label.pixel_size = 0.004
	sign_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	sign_label.modulate = Color("#FFD23F")
	sign_label.outline_size = 8
	sign_label.outline_modulate = Color("#0F0C18")
	sign_label.position = Vector3(-0.2, 2.55, 0.0)
	sign_label.text = tr("lobby.limo")
	add_child(sign_label)

func _process(delta: float) -> void:
	if is_departing:
		for w in _wheels:
			w.rotation.z -= delta * 10.0
