extends Node3D

var player: PlayerController
var hud: GameHUD
var props_ctrl: LobbyPropsController
var _door_l: Node3D
var _door_r: Node3D
var _floor_sign: Label3D
var _floor_btn_meshes: Dictionary = {} # floor_num -> MeshInstance3D
var _remote_avatars: Dictionary = {}
var _ready_count: int = 0
var _ready_total: int = 1
var _ready_countdown: float = -1.0
var _doors_opened: bool = false

func _ready() -> void:
	GameState.phase = "elevator"
	props_ctrl = LobbyPropsController.new()
	props_ctrl.name = "ElevatorPropsController"
	for iid in GameState.purchased_for_elevator:
		props_ctrl.purchased_for_elevator.append(str(iid))
	props_ctrl.sketchy_collected = GameState.sketchy_collected
	add_child(props_ctrl)
	props_ctrl.sketchy_delivered.connect(_on_sketchy_delivered)
	props_ctrl.toast_requested.connect(func(msg: String): if hud != null: hud.show_toast(msg))

	_build_environment()
	_build_cabin()
	_build_floor_selector()
	_spawn_player_and_hud()
	I18n.locale_changed.connect(func(_l): _refresh_floor_sign(); _refresh_floor_buttons())
	GameState.state_changed.connect(func(): _refresh_floor_sign(); _refresh_floor_buttons())
	if Net.has_signal("remote_pose_received"):
		Net.remote_pose_received.connect(_on_remote_pose)
	if Net.has_signal("players_changed"):
		Net.players_changed.connect(_sync_remote_avatars)
	if Net.has_signal("ready_state_changed"):
		Net.ready_state_changed.connect(_on_ready_state)
	_sync_remote_avatars()

func _build_environment() -> void:
	var we := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("#120E1E")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#584973")
	env.ambient_light_energy = 0.85
	we.environment = env
	add_child(we)

	var light := OmniLight3D.new()
	light.position = Vector3(0, 2.8, 0)
	light.light_color = Color("#FFE7BD")
	light.light_energy = 2.6
	light.omni_range = 9.0
	add_child(light)

func _build_cabin() -> void:
	var sc: PackedScene = load("res://assets/models/elevator.glb")
	if sc != null:
		var elev := sc.instantiate()
		add_child(elev)
		_door_l = elev.find_child("Door_L", true, false) as Node3D
		_door_r = elev.find_child("Door_R", true, false) as Node3D
		var dbtn := elev.find_child("DoorButton", true, false) as Node3D
		if dbtn != null:
			var can_exit_down := GameState.is_quota_met() or GameState.bank <= 0
			var btn_key := "elevator.door_btn"
			if GameState.elevator_mode == "down" and can_exit_down:
				btn_key = "elevator.bankrupt_exit" if (GameState.bank <= 0 and not GameState.is_quota_met()) else "elevator.exit_to_entrance"
			elif GameState.elevator_mode == "switch":
				btn_key = "elevator.go_selected_floor"
			InteractProxy.attach(dbtn, Vector3(0.32, 0.32, 0.24), btn_key, func(_p):
				if GameState.elevator_mode == "down":
					if not GameState.is_quota_met() and GameState.bank > 0:
						Audio.play_sfx("lose")
						if hud != null:
							hud.show_toast(tr("elevator.cannot_leave_early"))
						return
					Audio.play_sfx("door")
					Net.request_travel_ready("elevator_to_entrance")
				else:
					Audio.play_sfx("door")
					Net.request_travel_ready("elevator_exit")
			)
		var fsa := elev.find_child("FloorSignAnchor", true, false) as Node3D
		if fsa != null:
			_floor_sign = Label3D.new()
			_floor_sign.font = UiFonts.main_font()
			_floor_sign.font_size = 44
			_floor_sign.pixel_size = 0.0032
			_floor_sign.modulate = Color("#FFD23F")
			_floor_sign.outline_size = 4
			_floor_sign.outline_modulate = Color("#0F0C18")
			fsa.add_child(_floor_sign)
			_refresh_floor_sign()

	# Physics floor & walls
	var sb := StaticBody3D.new()
	for spec in [
		[Vector3(0, -0.1, 0), Vector3(5.0, 0.2, 5.0)],
		[Vector3(0, 3.3, 0), Vector3(5.0, 0.2, 5.0)],
		[Vector3(0, 1.6, -2.3), Vector3(5.0, 3.2, 0.2)],
		[Vector3(0, 1.6, 2.3), Vector3(5.0, 3.2, 0.2)],
		[Vector3(-2.3, 1.6, 0), Vector3(0.2, 3.2, 5.0)],
		[Vector3(2.3, 1.6, 0), Vector3(0.2, 3.2, 5.0)],
	]:
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new(); bs.size = spec[1]
		cs.shape = bs; cs.position = spec[0]
		sb.add_child(cs)
	add_child(sb)

	# Sketchy Guy puppet NPC (only when arriving / uncollected items)
	if GameState.elevator_mode == "up" or not GameState.sketchy_collected:
		var p_sc: PackedScene = load("res://characters/puppet.tscn")
		if p_sc != null:
			var sg := p_sc.instantiate() as PuppetAvatar
			sg.position = Vector3(-1.35, 0.0, -1.15)
			sg.rotation.y = 0.65
			sg.body_color = Color("#B794F4")
			sg.hat_id = "beanie"
			sg.outfit_id = "cloak_cape"
			sg.accessory_id = "shades"
			sg.set_display_name(tr("elevator.sketchy"))
			add_child(sg)
			props_ctrl.wire_sketchy_guy(sg, GameState.item_manager)

	# In switch mode (quota not met), show locked "Leave Casino" button (or unlocked exit if bankrupt at $0)
	if GameState.elevator_mode == "switch":
		var bankrupt_now := GameState.bank <= 0
		var lock_btn := MeshInstance3D.new()
		var lbm := BoxMesh.new(); lbm.size = Vector3(0.96, 0.22, 0.06)
		lock_btn.mesh = lbm
		lock_btn.position = Vector3(-2.08, 1.38, 0.0)
		lock_btn.rotation.y = PI * 0.5
		var lmat := StandardMaterial3D.new()
		lmat.albedo_color = Color("#1F4B32") if bankrupt_now else Color("#4B1D24")
		lmat.roughness = 0.65
		lmat.emission_enabled = true
		lmat.emission = Color("#22C55E") if bankrupt_now else Color("#EF4444")
		lmat.emission_energy_multiplier = 0.55 if bankrupt_now else 0.35
		lock_btn.material_override = lmat
		var llbl := Label3D.new()
		llbl.font = UiFonts.main_font()
		llbl.font_size = 24
		llbl.pixel_size = 0.0022
		llbl.modulate = Color("#86EFAC") if bankrupt_now else Color("#FCA5A5")
		llbl.outline_size = 4
		llbl.outline_modulate = Color("#0F0C18")
		llbl.position = Vector3(0.0, 0.0, 0.036)
		llbl.text = tr("elevator.bankrupt_exit") if bankrupt_now else tr("elevator.leave_locked_btn")
		lock_btn.add_child(llbl)
		var lkey := "elevator.bankrupt_exit" if bankrupt_now else "elevator.leave_locked_btn"
		InteractProxy.attach(lock_btn, Vector3(0.98, 0.24, 0.14), lkey, func(_p):
			if GameState.bank <= 0 or GameState.is_quota_met():
				Audio.play_sfx("door")
				Net.request_travel_ready("elevator_to_entrance")
				return
			Audio.play_sfx("lose")
			if hud != null:
				hud.show_toast(tr("elevator.cannot_leave_early"))
		)
		add_child(lock_btn)

func _on_sketchy_delivered(_delivered: Array) -> void:
	GameState.purchased_for_elevator.clear()
	GameState.sketchy_collected = true
	GameState.state_changed.emit()

func _build_floor_selector() -> void:
	# Physical 3D Floor Selector Panel on right elevator wall (x = 2.08, facing -X, y = 1.56 to clear RailR at y = 1.02)
	if GameState.elevator_mode == "down":
		return
	var panel := Node3D.new()
	panel.name = "FloorSelectorPanel"
	panel.position = Vector3(2.08, 1.56, -0.15)
	panel.rotation.y = -PI * 0.5
	add_child(panel)

	var back := MeshInstance3D.new()
	var bbm := BoxMesh.new(); bbm.size = Vector3(1.18, 1.12, 0.08)
	back.mesh = bbm
	var bmat := StandardMaterial3D.new(); bmat.albedo_color = Color("#1B1629"); bmat.roughness = 0.55; bmat.metallic = 0.35
	back.material_override = bmat
	panel.add_child(back)

	var hdr := Label3D.new()
	hdr.font = UiFonts.main_font()
	hdr.font_size = 30
	hdr.pixel_size = 0.0026
	hdr.modulate = Color("#FFD23F")
	hdr.outline_size = 4
	hdr.outline_modulate = Color("#0F0C18")
	hdr.position = Vector3(0.0, 0.44, 0.05)
	hdr.text = tr("elevator.select_floor")
	panel.add_child(hdr)

	for fl in [1, 2, 3, 4]:
		var row_y := 0.24 - float(fl - 1) * 0.21
		var fc := Config.get_floor_config(fl)
		var btn := MeshInstance3D.new()
		var bm := BoxMesh.new(); bm.size = Vector3(1.02, 0.16, 0.06)
		btn.mesh = bm
		btn.position = Vector3(0.0, row_y, 0.05)
		panel.add_child(btn)
		_floor_btn_meshes[fl] = btn

		var lbl := Label3D.new()
		lbl.name = "FloorBtnLbl"
		lbl.font = UiFonts.main_font()
		lbl.font_size = 24
		lbl.pixel_size = 0.0023
		lbl.modulate = Color.WHITE
		lbl.outline_size = 4
		lbl.outline_modulate = Color("#0F0C18")
		lbl.position = Vector3(0.0, 0.0, 0.036)
		btn.add_child(lbl)

		var target_fl: int = fl
		InteractProxy.attach(btn, Vector3(1.04, 0.18, 0.14), "elevator.pick_floor", func(_p):
			var max_fl: int = GameState.get_max_unlocked_floor()
			if target_fl > max_fl:
				Audio.play_sfx("lose")
				var unlock_day: int = (target_fl - 1) * int(Config.CAMPAIGN.get("days_per_floor", 3)) + 1
				if hud != null:
					hud.show_toast(tr("elevator.floor_locked") % [target_fl, unlock_day])
				return
			Audio.play_sfx("key_click")
			Net.request_select_floor(target_fl)
			if hud != null:
				var fcfg := Config.get_floor_config(target_fl)
				hud.show_toast("%s %d — %s" % [tr("hud.floor"), target_fl, tr(str(fcfg["name_key"]))])
		)
	_refresh_floor_buttons()

func _refresh_floor_buttons() -> void:
	var max_fl: int = GameState.get_max_unlocked_floor()
	var dpf: int = int(Config.CAMPAIGN.get("days_per_floor", 3))
	for fl in _floor_btn_meshes.keys():
		var mi := _floor_btn_meshes[fl] as MeshInstance3D
		if mi == null or not is_instance_valid(mi):
			continue
		var fl_int := int(fl)
		var unlocked := fl_int <= max_fl
		var selected := unlocked and (fl_int == GameState.floor_num)
		var m := StandardMaterial3D.new()
		if not unlocked:
			m.albedo_color = Color("#1F1B2B")
			m.roughness = 0.75
		elif selected:
			m.albedo_color = Color("#22C55E")
			m.roughness = 0.45
			m.emission_enabled = true
			m.emission = Color("#22C55E")
			m.emission_energy_multiplier = 0.85
		else:
			m.albedo_color = Color("#33294A")
			m.roughness = 0.45
		mi.material_override = m
		var lbl := mi.get_node_or_null("FloorBtnLbl") as Label3D
		if lbl != null:
			var fc := Config.get_floor_config(fl_int)
			if unlocked:
				var dyn_lim := GameState.get_bet_limits_for_floor(fl_int)
				lbl.modulate = Color.WHITE
				lbl.text = "%d%s · %s (%s-%s)" % [
					fl_int,
					tr("elevator.floor_unit"),
					tr(str(fc["name_key"])),
					MoneyFmt.format_compact(int(dyn_lim["min_bet"])),
					MoneyFmt.format_compact(int(dyn_lim["max_bet"])),
				]
			else:
				var unlock_day := (fl_int - 1) * dpf + 1
				lbl.modulate = Color("#94A3B8")
				lbl.text = "%d%s · %s [%s]" % [
					fl_int,
					tr("elevator.floor_unit"),
					tr(str(fc["name_key"])),
					tr("elevator.floor_locked_tag") % unlock_day,
				]

func _refresh_floor_sign() -> void:
	if _floor_sign != null:
		var base_txt := ""
		if GameState.elevator_mode == "down":
			base_txt = tr("elevator.returning_lobby")
		elif GameState.elevator_mode == "switch":
			var fc := Config.get_floor_config(GameState.floor_num)
			base_txt = "%s %d — %s\n%s" % [tr("hud.floor"), GameState.floor_num, tr(str(fc["name_key"])), tr("elevator.switch_floor_sign")]
		else:
			var fc := Config.get_floor_config(GameState.floor_num)
			base_txt = "%s %d — %s" % [tr("hud.floor"), GameState.floor_num, tr(str(fc["name_key"]))]
		if _ready_count > 0 and _ready_total > 1:
			var extra := " (%.0fs)" % ceil(_ready_countdown) if _ready_countdown > 0.0 else ""
			_floor_sign.text = "%s\n(%d / %d)%s" % [base_txt, _ready_count, _ready_total, extra]
		else:
			_floor_sign.text = base_txt

func _on_ready_state(ready_count: int, total: int, countdown: float) -> void:
	_ready_count = ready_count
	_ready_total = maxi(1, total)
	_ready_countdown = countdown
	_refresh_floor_sign()
	if ready_count >= _ready_total and ready_count > 0:
		_animate_doors_open()
	elif ready_count > 0 and ready_count < _ready_total and hud != null:
		hud.show_toast(tr("elevator.waiting_all") % [ready_count, _ready_total])

func _animate_doors_open() -> void:
	if _doors_opened:
		return
	_doors_opened = true
	if _door_l != null and _door_r != null:
		var tw := create_tween()
		tw.tween_property(_door_l, "position:x", -1.42, 0.55)
		tw.parallel().tween_property(_door_r, "position:x", 1.42, 0.55)

func _spawn_player_and_hud() -> void:
	var p_sc: PackedScene = load("res://player/player.tscn")
	if p_sc != null:
		player = p_sc.instantiate() as PlayerController
		player.position = Vector3(0.2, 0.15, 0.4)
		player.rotation.y = PI
		add_child(player)
	var h_sc: PackedScene = load("res://ui/hud.tscn")
	if h_sc != null:
		hud = h_sc.instantiate() as GameHUD
		add_child(hud)
	if player != null and hud != null:
		player.hover_changed.connect(hud.set_hover)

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
		av.visible = str(pinfo.get("phase", "")) == "elevator"
		av.set_collider_enabled(av.visible)

func _on_remote_pose(pid: int, pos: Vector3, rot_y: float, p_phase: String) -> void:
	if pid == GameState.local_peer_id:
		return
	var av: PuppetAvatar = _remote_avatars.get(pid, null)
	if av != null:
		av.visible = (p_phase == "elevator")
		av.set_collider_enabled(av.visible)
		if av.visible:
			av.push_remote_pose(pos, rot_y)
