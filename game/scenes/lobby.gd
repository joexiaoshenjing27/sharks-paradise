extends Node3D

var player: PlayerController
var hud: GameHUD
var props_ctrl: LobbyPropsController
var _limo: LimoVehicle
var _limo_sign: Label3D
var _remote_avatars: Dictionary = {}
var _seated_peers: Dictionary = {}
var _ring_timer: float = 0.0
var _door_opened_once: bool = false

func _ready() -> void:
	GameState.phase = "lobby"
	props_ctrl = LobbyPropsController.new()
	props_ctrl.name = "LobbyPropsController"
	add_child(props_ctrl)
	props_ctrl.checkout_completed.connect(_on_checkout_completed)
	props_ctrl.toast_requested.connect(func(msg: String): if hud != null: hud.show_toast(msg))

	_build_environment()
	_build_ground_and_scenery()
	_build_interactables()
	_spawn_player_and_hud()
	if Net.has_signal("ready_state_changed"):
		Net.ready_state_changed.connect(_on_ready_state)
	if Net.has_signal("limo_seats_changed"):
		Net.limo_seats_changed.connect(_on_limo_seats_changed)
	if Net.has_signal("limo_departing"):
		Net.limo_departing.connect(_on_limo_departing)
	if Net.has_signal("remote_pose_received"):
		Net.remote_pose_received.connect(_on_remote_pose)
	if Net.has_signal("players_changed"):
		Net.players_changed.connect(_sync_remote_avatars)
	GameState.state_changed.connect(_on_state_changed)
	_sync_remote_avatars()
	_on_state_changed()

func _build_environment() -> void:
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
	env.fog_density = 0.005
	we.environment = env
	add_child(we)

	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.light_color = Color("#FFF0D4")
	sun.light_energy = 1.35
	sun.shadow_enabled = true
	sun.rotation_degrees = Vector3(-42.0, 32.0, 0.0)
	add_child(sun)

func _build_ground_and_scenery() -> void:
	var ground := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new(); bs.size = Vector3(80, 0.5, 80)
	cs.shape = bs; cs.position = Vector3(0, -0.25, 0)
	ground.add_child(cs)
	var gm := MeshInstance3D.new()
	var pm := PlaneMesh.new(); pm.size = Vector2(80, 80)
	gm.mesh = pm
	var gmat := StandardMaterial3D.new(); gmat.albedo_color = Color("#34A853"); gmat.roughness = 0.90; gmat.metallic_specular = 0.25
	gm.material_override = gmat
	ground.add_child(gm)
	add_child(ground)

	var road := MeshInstance3D.new()
	var rm := BoxMesh.new(); rm.size = Vector3(44, 0.04, 6.2)
	road.mesh = rm; road.position = Vector3(0, 0.02, -9.0)
	var rmat := StandardMaterial3D.new(); rmat.albedo_color = Color("#343340"); rmat.roughness = 0.92
	road.material_override = rmat
	add_child(road)

	var h_sc: PackedScene = load("res://assets/models/house.glb")
	if h_sc != null:
		for sp in [
			[Vector3(-16, 0, -17), 0.0],
			[Vector3(0, 0, -18), 0.0],
			[Vector3(16, 0, -17), 0.0],
		]:
			var h := h_sc.instantiate() as Node3D
			h.position = sp[0]
			h.rotation.y = sp[1]
			add_child(h)
			ColliderUtil.add_mesh_aabb_collider(h, 0.08)

	var t_sc: PackedScene = load("res://assets/models/tree.glb")
	if t_sc != null:
		for pos in [
			Vector3(-18, 0, -4), Vector3(-18, 0, 6), Vector3(-15, 0, 14),
			Vector3(18, 0, -4), Vector3(18, 0, 6), Vector3(15, 0, 14),
			Vector3(-6, 0, 16), Vector3(6, 0, 16),
		]:
			var tr_n := t_sc.instantiate() as Node3D
			tr_n.position = pos
			add_child(tr_n)
			ColliderUtil.add_cylinder_collider(tr_n, 0.55, 3.6, Vector3(0.0, 1.8, 0.0))

	# Perimeter fence posts (all 4 sides around playable yard: x in [-21, 21], z in [-13, 19])
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	var post_mesh := BoxMesh.new(); post_mesh.size = Vector3(0.24, 1.35, 0.24)
	var pmat := StandardMaterial3D.new(); pmat.albedo_color = Color("#E8DFD1"); pmat.roughness = 0.84
	post_mesh.material = pmat
	mm.mesh = post_mesh
	var posts: Array[Vector3] = []
	for x in range(-21, 22, 3):
		posts.append(Vector3(float(x), 0.675, 19.0))
		posts.append(Vector3(float(x), 0.675, -13.0))
	for z in range(-10, 19, 3):
		posts.append(Vector3(-21.0, 0.675, float(z)))
		posts.append(Vector3(21.0, 0.675, float(z)))
	mm.instance_count = posts.size()
	for i in range(posts.size()):
		mm.set_instance_transform(i, Transform3D(Basis.IDENTITY, posts[i]))
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	add_child(mmi)

	# Horizontal white fence rails + low cartoon perimeter hedge & road curb
	var rail_mat := StandardMaterial3D.new(); rail_mat.albedo_color = Color("#F2ECE1"); rail_mat.roughness = 0.82
	var hedge_mat := StandardMaterial3D.new(); hedge_mat.albedo_color = Color("#247A3C"); hedge_mat.roughness = 0.90
	var curb_mat := StandardMaterial3D.new(); curb_mat.albedo_color = Color("#C9C4BC"); curb_mat.roughness = 0.88
	for rspec in [
		[Vector3(0.0, 0.45, 19.0), Vector3(42.2, 0.14, 0.10), rail_mat],
		[Vector3(0.0, 1.05, 19.0), Vector3(42.2, 0.14, 0.10), rail_mat],
		[Vector3(-21.0, 0.45, 3.0), Vector3(0.10, 0.14, 32.2), rail_mat],
		[Vector3(-21.0, 1.05, 3.0), Vector3(0.10, 0.14, 32.2), rail_mat],
		[Vector3(21.0, 0.45, 3.0), Vector3(0.10, 0.14, 32.2), rail_mat],
		[Vector3(21.0, 1.05, 3.0), Vector3(0.10, 0.14, 32.2), rail_mat],
		[Vector3(0.0, 0.45, -13.0), Vector3(42.2, 0.14, 0.10), rail_mat],
		[Vector3(0.0, 1.05, -13.0), Vector3(42.2, 0.14, 0.10), rail_mat],
		[Vector3(0.0, 0.32, 19.45), Vector3(43.2, 0.64, 0.65), hedge_mat],
		[Vector3(-21.45, 0.32, 3.0), Vector3(0.65, 0.64, 33.2), hedge_mat],
		[Vector3(21.45, 0.32, 3.0), Vector3(0.65, 0.64, 33.2), hedge_mat],
		[Vector3(0.0, 0.14, -12.45), Vector3(42.6, 0.28, 0.45), curb_mat],
	]:
		var rmi := MeshInstance3D.new()
		var rbm := BoxMesh.new(); rbm.size = rspec[1]
		rmi.mesh = rbm
		rmi.position = rspec[0]
		rmi.material_override = rspec[2]
		rmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(rmi)

	# Airtight invisible perimeter collision walls (height 12m so double-jump cannot escape)
	var walls_sb := StaticBody3D.new()
	walls_sb.name = "LobbyPerimeterWalls"
	for wspec in [
		[Vector3(0.0, 6.0, 19.4), Vector3(44.0, 12.0, 0.8)],
		[Vector3(0.0, 6.0, -13.4), Vector3(44.0, 12.0, 0.8)],
		[Vector3(-21.4, 6.0, 3.0), Vector3(0.8, 12.0, 34.0)],
		[Vector3(21.4, 6.0, 3.0), Vector3(0.8, 12.0, 34.0)],
	]:
		var wcs := CollisionShape3D.new()
		var wbs := BoxShape3D.new(); wbs.size = wspec[1]
		wcs.shape = wbs
		wcs.position = wspec[0]
		walls_sb.add_child(wcs)
	add_child(walls_sb)

	var sf_sc: PackedScene = load("res://assets/models/shark_fountain.glb")
	if sf_sc != null:
		var sf := sf_sc.instantiate() as Node3D
		sf.position = Vector3(0, 0, 2.0)
		add_child(sf)
		ColliderUtil.add_cylinder_collider(sf, 2.18, 2.4, Vector3(0.0, 1.2, 0.0))

func _build_interactables() -> void:
	# 1. Loan Shark Phone Booth
	var pb_sc: PackedScene = load("res://assets/models/phone_booth.glb")
	if pb_sc != null:
		var pb := pb_sc.instantiate() as Node3D
		pb.position = Vector3(-5.2, 0, 1.2)
		pb.rotation.y = 0.45
		add_child(pb)
		ColliderUtil.add_mesh_aabb_collider(pb, 0.06)
		var pb_proxy := InteractProxy.attach(pb, Vector3(1.3, 2.4, 1.3), "lobby.phone", func(_p):
			Audio.play_sfx("btn_press")
			if hud != null: hud.open_modal("phone")
		, "", Vector3(0.0, 1.2, 0.0))
		if pb_proxy != null and pb_proxy.has_method("set_front_facing"):
			pb_proxy.call("set_front_facing", Vector3(0.0, 0.0, 1.0), 0.15)

	# 2. Item Trailer (physical shelf -> checkout box -> BUY / REROLL)
	var it_sc: PackedScene = load("res://assets/models/item_trailer.glb")
	if it_sc != null:
		var it := it_sc.instantiate() as Node3D
		it.position = Vector3(-10.5, 0, 7.5)
		it.rotation.y = 0.5
		add_child(it)
		# Hull & counter colliders exclude the protruding overhead awning (no 0.52m invisible wall)
		ColliderUtil.add_box_collider(it, Vector3(5.8, 2.75, 2.50), Vector3(0.0, 1.38, 0.0), ColliderUtil.PROP_LAYER, "TrailerHullCol")
		ColliderUtil.add_box_collider(it, Vector3(4.75, 1.02, 0.96), Vector3(0.0, 0.51, 1.48), ColliderUtil.PROP_LAYER, "TrailerCounterCol")
		# Layer-1 back occluder behind counter so InteractRay cannot shop through the trailer's back wall
		ColliderUtil.add_box_collider(it, Vector3(5.6, 2.5, 0.25), Vector3(0.0, 1.35, 0.95), ColliderUtil.WORLD_LAYER, "TrailerBackOccluder")
		props_ctrl.wire_item_trailer(
			it,
			GameState.day_seed if not GameState.day_seed.is_empty() else "D1-SHOP",
			func(): return GameState.tickets,
			func(delta: int, reason: String):
				if GameState.is_authority():
					GameState.add_tickets(delta, reason)
		)

	# 3. Body Shredder (Eye / Mouth / Body for Tickets)
	var bs_sc: PackedScene = load("res://assets/models/body_shredder.glb")
	if bs_sc != null:
		var bs := bs_sc.instantiate() as Node3D
		bs.position = Vector3(9.5, 0, 2.0)
		bs.rotation.y = -0.6
		add_child(bs)
		ColliderUtil.add_mesh_aabb_collider(bs, 0.06)
		props_ctrl.wire_body_shredder(
			bs,
			GameState.body_effects,
			func(): return GameState.tickets,
			func(delta: int, reason: String):
				if GameState.is_authority():
					GameState.add_tickets(delta, reason)
				Net.send_appearance_update()
		)

	# 4. Wardrobe
	var wd_sc: PackedScene = load("res://assets/models/wardrobe.glb")
	if wd_sc != null:
		var wd := wd_sc.instantiate() as Node3D
		wd.position = Vector3(7.5, 0, 8.8)
		wd.rotation.y = -2.4
		add_child(wd)
		ColliderUtil.add_mesh_aabb_collider(wd, 0.06)
		var wd_proxy := InteractProxy.attach(wd, Vector3(2.3, 2.5, 1.3), "lobby.wardrobe", func(_p):
			Audio.play_sfx("btn_press")
			if hud != null: hud.open_modal("wardrobe")
		, "", Vector3(0.0, 1.25, 0.0))
		if wd_proxy != null and wd_proxy.has_method("set_front_facing"):
			wd_proxy.call("set_front_facing", Vector3(0.0, 0.0, 1.0), 0.15)

	# 5. Basketball Hoop + Basketball + Baseball Bat + Test Buddy
	var hoop_sc: PackedScene = load("res://assets/models/hoop.glb")
	if hoop_sc != null:
		var hoop := hoop_sc.instantiate() as Node3D
		hoop.position = Vector3(-1.5, 0, 13.5)
		hoop.rotation.y = PI
		add_child(hoop)
		# Shift ReturnButton slightly forward to clear Layer-1 pole collider
		var ret_btn_n := hoop.find_child("ReturnButton", true, false) as Node3D
		if ret_btn_n != null:
			ret_btn_n.position.z = 0.22
		# Solid pole, base pad, backboard & rim bars on Layer 1 so basketballs bounce naturally
		var hbody := StaticBody3D.new()
		hbody.collision_layer = 1
		hbody.collision_mask = 0
		for hspec in [
			[Vector3(0.32, 3.2, 0.32), Vector3(0.0, 1.6, 0.0)],
			[Vector3(0.75, 0.24, 0.90), Vector3(0.0, 0.12, -0.10)],
			[Vector3(1.85, 1.25, 0.14), Vector3(0.0, 3.15, 0.42)],
			[Vector3(0.56, 0.06, 0.06), Vector3(0.0, 2.94, 1.00)],
			[Vector3(0.56, 0.06, 0.06), Vector3(0.0, 2.94, 0.48)],
			[Vector3(0.06, 0.06, 0.56), Vector3(-0.26, 2.94, 0.74)],
			[Vector3(0.06, 0.06, 0.56), Vector3(0.26, 2.94, 0.74)],
		]:
			var hcs := CollisionShape3D.new()
			var hbx := BoxShape3D.new(); hbx.size = hspec[0]
			hcs.shape = hbx; hcs.position = hspec[1]
			hbody.add_child(hcs)
		hoop.add_child(hbody)
		props_ctrl.wire_basketball_hoop(hoop, Vector3(-1.5, 0.4, 9.5), func(pos: Vector3):
			spawn_dropped_item("basketball", pos, Vector3.ZERO)
		)
	spawn_dropped_item("basketball", Vector3(-1.5, 0.4, 9.5), Vector3.ZERO)
	spawn_dropped_item("bat", Vector3(2.8, 0.5, 7.5), Vector3.ZERO)

	if ResourceLoader.exists("res://assets/models/test_buddy.glb"):
		var tb_sc: PackedScene = load("res://assets/models/test_buddy.glb")
		if tb_sc != null:
			var tb := tb_sc.instantiate() as Node3D
			tb.position = Vector3(4.2, 0.0, 7.8)
			tb.rotation.y = -0.6
			add_child(tb)
			ColliderUtil.add_cylinder_collider(tb, 0.42, 1.65, Vector3(0.0, 0.82, 0.0))
			props_ctrl.wire_test_buddy(tb)

	# 6. Jeff's Limo (door opens after answering Loan Shark Phone; all players sit inside to depart)
	_limo = LimoVehicle.new()
	_limo.position = Vector3(0.0, 0.04, -8.5)
	add_child(_limo)
	_limo_sign = _limo.sign_label
	_limo.set_door_open(GameState.phone_answered, false)
	_door_opened_once = GameState.phone_answered
	_limo.setup_boarding(_on_limo_interact, "lobby.limo_board")

func _on_state_changed() -> void:
	if _limo == null:
		return
	if GameState.phone_answered and not _door_opened_once:
		_door_opened_once = true
		_limo.set_door_open(true, true)
		Audio.play_sfx("door", 0.0)
		if hud != null:
			hud.show_toast(tr("lobby.limo_door_opened"))
	elif not GameState.phone_answered and _limo.door_open:
		_door_opened_once = false
		_limo.set_door_open(false, false)

func _on_limo_interact(p: Node) -> void:
	if _limo == null or _limo.is_departing:
		return
	if not GameState.phone_answered:
		Audio.play_sfx("lose", 0.0)
		if hud != null:
			hud.show_toast(tr("lobby.answer_phone_first"))
		return
	if p == player and player != null and not player.is_seated:
		Audio.play_sfx("door", 0.0)
		var seat_idx := 0
		if _seated_peers.has(GameState.local_peer_id):
			seat_idx = int(_seated_peers[GameState.local_peer_id])
		else:
			seat_idx = _seated_peers.size() % 6
		player.enter_limo_seat(_limo.get_seat_node(seat_idx), _limo.get_exit_world_pos(), func():
			Net.request_limo_seat("lobby_limo", false)
		)
		if hud != null:
			hud.show_toast(tr("lobby.limo_seated_hint"))
		Net.request_limo_seat("lobby_limo", true)

func _on_limo_seats_changed(zone: String, seated_peers: Dictionary, total: int) -> void:
	if zone != "lobby_limo" or _limo == null:
		return
	_seated_peers = seated_peers.duplicate(true)
	var cnt := _seated_peers.size()
	if cnt > 0:
		_limo.set_sign_text("%s\n%s %d/%d" % [tr("lobby.limo"), tr("lobby.limo_waiting"), cnt, total])
	else:
		_limo.set_sign_text(tr("lobby.limo"))
	# Snap seated local/remote players into their assigned limo seats
	if player != null and player.is_seated and _seated_peers.has(GameState.local_peer_id):
		var snode := _limo.get_seat_node(int(_seated_peers[GameState.local_peer_id]))
		player._seat_node = snode
	for pid in _remote_avatars.keys():
		var av: PuppetAvatar = _remote_avatars[pid]
		if av != null:
			var is_in := _seated_peers.has(int(pid))
			av.set_seated(is_in)
			if is_in:
				var sn := _limo.get_seat_node(int(_seated_peers[int(pid)]))
				av.global_position = sn.global_position
				av.global_rotation.y = sn.global_rotation.y

func _on_limo_departing(zone: String, _next_phase: String) -> void:
	if zone != "lobby_limo" or _limo == null:
		return
	if player != null:
		player.seat_locked = true
	if hud != null:
		hud.show_toast(tr("lobby.limo_departing"))
	_limo.play_drive_off(Callable())

func _on_checkout_completed(item_ids: Array, _total_cost: int) -> void:
	for iid in item_ids:
		GameState.purchased_for_elevator.append(str(iid))
	GameState.sketchy_collected = false
	GameState.state_changed.emit()

func on_player_drop_shop_item(p: Node) -> void:
	if props_ctrl != null:
		props_ctrl.return_held_shop_item(p)

func on_player_q_shop_item(p: Node, hovered_node: Node = null) -> void:
	if props_ctrl != null:
		props_ctrl.handle_q_on_shop_item(p, hovered_node)

func on_player_bat_swing(origin: Vector3, forward: Vector3) -> void:
	if props_ctrl != null:
		props_ctrl.try_bat_whack(origin, forward)

func spawn_dropped_item(item_type: String, pos: Vector3, impulse: Vector3) -> void:
	var model_path := "res://assets/models/basketball.glb" if item_type == "basketball" else "res://assets/models/bat.glb"
	var lkey := "lobby.basketball" if item_type == "basketball" else "lobby.bat"
	var rb := RigidBody3D.new()
	rb.position = pos
	rb.mass = 0.65 if item_type == "basketball" else 1.1
	# Layer 2 (props) so thrown balls don't collide with player's Layer-1 capsule right in front of camera
	rb.collision_layer = 2
	rb.collision_mask = ColliderUtil.WORLD_LAYER | ColliderUtil.PROP_LAYER
	rb.continuous_cd = true
	if item_type == "basketball":
		var pm := PhysicsMaterial.new()
		pm.bounce = 0.72
		pm.friction = 0.6
		rb.physics_material_override = pm
	var cs := CollisionShape3D.new()
	if item_type == "basketball":
		var sp := SphereShape3D.new(); sp.radius = 0.21
		cs.shape = sp
	else:
		var bx := BoxShape3D.new(); bx.size = Vector3(0.18, 0.18, 0.85)
		cs.shape = bx
	rb.add_child(cs)
	var sc: PackedScene = load(model_path)
	if sc != null:
		rb.add_child(sc.instantiate())
	var hit_sz := Vector3(0.50, 0.50, 0.50) if item_type == "basketball" else Vector3(0.55, 0.55, 0.95)
	InteractProxy.attach(rb, hit_sz, lkey, func(p):
		if p != null and p.has_method("pickup_item"):
			p.call("pickup_item", item_type, model_path)
			if item_type == "basketball" and hud != null:
				hud.show_toast(tr("lobby.ball_picked_hint"))
			rb.queue_free()
	)
	add_child(rb)
	if item_type == "basketball" and props_ctrl != null:
		props_ctrl.register_basketball(rb)
	if impulse.length() > 0.01:
		rb.linear_velocity = impulse

func _spawn_player_and_hud() -> void:
	var p_sc: PackedScene = load("res://player/player.tscn")
	if p_sc != null:
		player = p_sc.instantiate() as PlayerController
		player.position = Vector3(0.0, 0.2, 6.2)
		add_child(player)
	var h_sc: PackedScene = load("res://ui/hud.tscn")
	if h_sc != null:
		hud = h_sc.instantiate() as GameHUD
		add_child(hud)
	if player != null and hud != null:
		player.hover_changed.connect(hud.set_hover)
		if player.has_signal("throw_charge_changed") and hud.has_method("set_throw_charge"):
			player.throw_charge_changed.connect(hud.set_throw_charge)

func _process(delta: float) -> void:
	if not GameState.phone_answered:
		_ring_timer += delta
		if _ring_timer >= 6.0:
			_ring_timer = 0.0
			Audio.play_sfx("phone_ring", 0.0)

func _on_ready_state(ready_count: int, total: int, countdown: float) -> void:
	if _limo_sign != null:
		if ready_count > 0:
			var extra := " (%.0fs)" % ceil(countdown) if countdown > 0.0 else ""
			_limo_sign.text = "%s\n%s %d/%d%s" % [tr("lobby.limo"), tr("hud.waiting_players"), ready_count, total, extra]
		else:
			_limo_sign.text = tr("lobby.limo")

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
		av.visible = str(pinfo.get("phase", "lobby")) == "lobby"
		av.set_collider_enabled(av.visible)

func _on_remote_pose(pid: int, pos: Vector3, rot_y: float, p_phase: String) -> void:
	if pid == GameState.local_peer_id:
		return
	var av: PuppetAvatar = _remote_avatars.get(pid, null)
	if av != null:
		av.visible = (p_phase == "lobby")
		av.set_collider_enabled(av.visible)
		if av.visible:
			av.push_remote_pose(pos, rot_y)
