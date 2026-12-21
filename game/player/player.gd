class_name PlayerController
extends CharacterBody3D

signal hover_changed(target_name: String, can_interact: bool)
signal throw_charge_changed(ratio: float, charging: bool)

const WALK_SPEED := 5.6
const SPRINT_SPEED := 8.8
const CROUCH_SPEED := 3.1
const JUMP_VEL := 6.6
const GRAVITY := 19.5
const STAND_EYE_Y := 1.36
const CROUCH_EYE_Y := 0.86
const SEATED_EYE_Y := 0.92
const KNOCKDOWN_EYE_Y := 0.36
const THROW_CHARGE_MAX_SEC := 1.15
const SETTINGS_PATH := "user://settings.cfg"

var mouse_sensitivity: float = 0.0024
var invert_y: bool = false
var held_item_type: String = ""
var held_item_scene: String = ""
var held_item_uid: String = ""
var is_seated: bool = false
var seat_locked: bool = false
var allow_pit_fall: bool = false

var _head: Node3D
var _camera: Camera3D
var _ray: RayCast3D
var _hands: ViewmodelHands
var _col_shape: CollisionShape3D
var _pitch: float = 0.0
var _jumps_left: int = 2
var _hovered_node: Node = null
var _dragging_proxy: InteractProxy = null
var _pose_send_accum: float = 0.0
var _safe_spawn_pos: Vector3 = Vector3(0.0, 0.5, 0.0)
var _knockdown_timer: float = 0.0
var _knockdown_roll_sign: float = 1.0
var _seat_node: Node3D = null
var _seat_exit_pos: Vector3 = Vector3.ZERO
var _seat_exit_cb: Callable = Callable()
var _throw_charging: bool = false
var _throw_charge: float = 0.0

func _ready() -> void:
	_load_controls()
	_head = get_node("Head") as Node3D
	_camera = get_node("Head/Camera3D") as Camera3D
	_ray = get_node("Head/Camera3D/InteractRay") as RayCast3D
	if _ray != null:
		# Layer 1 (world walls for occlusion) | Layer 3 (InteractProxy bitmask 4)
		_ray.collision_mask = 1 | InteractProxy.INTERACT_COLLISION_LAYER
	_hands = get_node("Head/Camera3D/ViewmodelHands") as ViewmodelHands
	_col_shape = get_node_or_null("CollisionShape3D") as CollisionShape3D
	_camera.current = true
	_safe_spawn_pos = global_position
	if Net.has_signal("player_knocked_down"):
		Net.player_knocked_down.connect(_on_net_knockdown)

func _on_net_knockdown(target_pid: int, hit_dir: Vector3, _by_pid: int) -> void:
	if target_pid == GameState.local_peer_id:
		apply_knockdown(hit_dir)

func apply_knockdown(hit_dir: Vector3) -> void:
	if is_seated:
		return
	_knockdown_timer = 2.4
	_knockdown_roll_sign = 1.0 if (randi() % 2 == 0) else -1.0
	var push := Vector3(hit_dir.x, 0.0, hit_dir.z)
	if push.length_squared() < 0.001:
		push = -global_transform.basis.z
	push = push.normalized()
	velocity = Vector3(push.x * 7.2, 4.0, push.z * 7.2)
	Audio.play_sfx("lose", 0.05)
	var cur := get_tree().current_scene
	var hud_node := cur.find_child("GameHUD", true, false) if cur != null else null
	if hud_node != null and hud_node.has_method("show_toast"):
		hud_node.call("show_toast", tr("player.knocked_down"))

func enter_limo_seat(seat_node: Node3D, exit_pos: Vector3, on_exit: Callable = Callable()) -> void:
	is_seated = true
	seat_locked = false
	_seat_node = seat_node
	_seat_exit_pos = exit_pos
	_seat_exit_cb = on_exit
	velocity = Vector3.ZERO
	if _col_shape != null:
		_col_shape.disabled = true
	if _seat_node != null and is_instance_valid(_seat_node):
		global_position = _seat_node.global_position
		rotation.y = _seat_node.global_rotation.y

func exit_limo_seat(force: bool = false) -> void:
	if not is_seated:
		return
	if seat_locked and not force:
		return
	is_seated = false
	_seat_node = null
	if _col_shape != null:
		_col_shape.disabled = false
	global_position = _seat_exit_pos
	velocity = Vector3.ZERO
	if _seat_exit_cb.is_valid():
		var cb := _seat_exit_cb
		_seat_exit_cb = Callable()
		cb.call()

func teleport_to(pos: Vector3) -> void:
	global_position = pos
	velocity = Vector3.ZERO
	_safe_spawn_pos = pos

func _load_controls() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(SETTINGS_PATH) == OK:
		mouse_sensitivity = clampf(float(cfg.get_value("controls", "sensitivity", 0.0024)), 0.0005, 0.01)
		invert_y = bool(cfg.get_value("controls", "invert_y", false))

func save_controls(sens: float, inv_y: bool) -> void:
	mouse_sensitivity = clampf(sens, 0.0005, 0.01)
	invert_y = inv_y
	var cfg := ConfigFile.new()
	cfg.load(SETTINGS_PATH)
	cfg.set_value("controls", "sensitivity", mouse_sensitivity)
	cfg.set_value("controls", "invert_y", invert_y)
	cfg.save(SETTINGS_PATH)

func _is_blocked() -> bool:
	return GameState.get("ui_modal_open") == true

func _is_key_down(kc: Key) -> bool:
	return Input.is_key_pressed(kc) or Input.is_physical_key_pressed(kc)

func _input(event: InputEvent) -> void:
	if _is_blocked():
		_dragging_proxy = null
		return
	# Handle captured mouse-look in _input so no HUD Control (e.g. hover prompt) can ever swallow it.
	if event is InputEventMouseMotion and Input.get_mouse_mode() == Input.MOUSE_MODE_CAPTURED:
		var mm := event as InputEventMouseMotion
		rotate_y(-mm.relative.x * mouse_sensitivity)
		var dy := mm.relative.y * mouse_sensitivity * (1.0 if invert_y else -1.0)
		_pitch = clampf(_pitch + dy, -1.42, 1.42)
		_head.rotation.x = _pitch
		if _hands != null and _hands.has_method("add_look_sway"):
			_hands.add_look_sway(mm.relative)

func _unhandled_input(event: InputEvent) -> void:
	if _is_blocked():
		_dragging_proxy = null
		return
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if not event.pressed:
			_dragging_proxy = null
			return
		if Input.get_mouse_mode() != Input.MOUSE_MODE_CAPTURED:
			Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
			return
		if _hovered_node is InteractProxy and (_hovered_node as InteractProxy).is_draggable():
			_dragging_proxy = _hovered_node as InteractProxy
			if _ray != null and _ray.is_colliding():
				_dragging_proxy.drag_to_world(_ray.get_collision_point())
			return
		# Left-click while holding bat always swings directly
		if held_item_type == "bat":
			_swing_bat()
			return
		# Left-click while holding Taser / Golden Chip prioritizes using it directly
		if held_item_type == "item:taser" or held_item_type == "item:golden_chip":
			_use_held_active_item()
			return
		_try_interact_or_use()
	elif event is InputEventKey:
		var k := event as InputEventKey
		var kc := k.physical_keycode if k.physical_keycode != KEY_NONE else k.keycode
		if not event.pressed:
			if (k.keycode == KEY_Q or kc == KEY_Q) and _throw_charging and held_item_type == "basketball":
				var pwr := _throw_charge
				_throw_charging = false
				_throw_charge = 0.0
				throw_charge_changed.emit(0.0, false)
				_throw_basketball(pwr)
			return
		if event.echo:
			return
		if is_seated:
			if (k.keycode == KEY_E or kc == KEY_E or k.keycode == KEY_Q or kc == KEY_Q or k.keycode == KEY_SPACE or kc == KEY_SPACE) and not seat_locked:
				exit_limo_seat()
			return
		if _knockdown_timer > 0.0:
			return
		if k.keycode == KEY_E or kc == KEY_E:
			_try_interact_or_use()
		elif k.keycode == KEY_Q or kc == KEY_Q:
			if held_item_type == "basketball":
				_throw_charging = true
				_throw_charge = 0.0
				throw_charge_changed.emit(0.0, true)
			elif held_item_type.begins_with("shop_item:"):
				var cur := get_tree().current_scene
				if cur != null and cur.has_method("on_player_q_shop_item"):
					cur.call("on_player_q_shop_item", self, _hovered_node)
				else:
					drop_held_item()
			else:
				drop_held_item()
		elif k.keycode == KEY_F or kc == KEY_F:
			if held_item_type == "bat":
				_swing_bat()
			elif held_item_type == "basketball":
				_throw_basketball(0.55)
			else:
				_use_held_active_item()
		elif k.keycode >= KEY_1 and k.keycode <= KEY_9:
			_equip_hotbar_slot(k.keycode - KEY_1)
		elif kc >= KEY_1 and kc <= KEY_9:
			_equip_hotbar_slot(kc - KEY_1)

func _physics_process(delta: float) -> void:
	var blocked := _is_blocked()

	# Seated inside Limo: follow seat transform & allow looking around
	if is_seated:
		if _seat_node != null and is_instance_valid(_seat_node):
			global_position = _seat_node.global_position
		_head.position.y = lerpf(_head.position.y, SEATED_EYE_Y, minf(1.0, delta * 12.0))
		if _camera != null:
			_camera.rotation.z = lerpf(_camera.rotation.z, 0.0, minf(1.0, delta * 8.0))
		if _hands != null:
			_hands.update_motion(delta, 0.0, true)
		_update_hover(true)
		_pose_send_accum += delta
		if _pose_send_accum >= (1.0 / float(Config.NET["pose_hz"])):
			_pose_send_accum = 0.0
			if Net.has_method("send_local_pose"):
				Net.send_local_pose(global_position, rotation.y)
		return

	# Knocked down by baseball bat
	if _knockdown_timer > 0.0:
		_knockdown_timer = maxf(0.0, _knockdown_timer - delta)
		if not is_on_floor():
			velocity.y -= GRAVITY * delta
		velocity.x = lerpf(velocity.x, 0.0, minf(1.0, delta * 4.5))
		velocity.z = lerpf(velocity.z, 0.0, minf(1.0, delta * 4.5))
		move_and_slide()
		var kd_blend := clampf(_knockdown_timer / 0.45, 0.0, 1.0)
		_head.position.y = lerpf(STAND_EYE_Y, KNOCKDOWN_EYE_Y, kd_blend)
		if _camera != null:
			_camera.rotation.z = lerpf(0.0, deg_to_rad(68.0) * _knockdown_roll_sign, kd_blend)
		if _hands != null:
			_hands.update_motion(delta, 0.0, is_on_floor())
		_update_hover(true)
		_pose_send_accum += delta
		if _pose_send_accum >= (1.0 / float(Config.NET["pose_hz"])):
			_pose_send_accum = 0.0
			if Net.has_method("send_local_pose"):
				Net.send_local_pose(global_position, rotation.y)
		return

	var input_dir := Vector2.ZERO
	var crouching := false
	var sprinting := false

	if not blocked:
		if _is_key_down(KEY_W): input_dir.y -= 1.0
		if _is_key_down(KEY_S): input_dir.y += 1.0
		if _is_key_down(KEY_A): input_dir.x -= 1.0
		if _is_key_down(KEY_D): input_dir.x += 1.0
		input_dir = input_dir.normalized()
		crouching = _is_key_down(KEY_CTRL)
		sprinting = _is_key_down(KEY_SHIFT) and not crouching
		if GameState.item_manager != null:
			GameState.item_manager.set_mic_hum_boost(_is_key_down(KEY_V))

	if is_on_floor():
		_jumps_left = 2
	else:
		velocity.y -= GRAVITY * delta

	var can_jump_now := true
	if GameState.body_effects != null:
		can_jump_now = GameState.body_effects.can_jump()

	if not blocked and can_jump_now and (Input.is_action_just_pressed("ui_accept") or _is_key_down(KEY_SPACE)) and _jumps_left > 0 and is_on_floor():
		velocity.y = JUMP_VEL
		_jumps_left -= 1
	elif not blocked and can_jump_now and Input.is_action_just_pressed("ui_accept") and _jumps_left > 0:
		velocity.y = JUMP_VEL
		_jumps_left -= 1

	var target_speed := CROUCH_SPEED if crouching else (SPRINT_SPEED if sprinting else WALK_SPEED)
	if GameState.body_effects != null:
		target_speed = GameState.body_effects.get_move_speed(sprinting, crouching)

	var wish := (global_transform.basis * Vector3(input_dir.x, 0.0, input_dir.y))
	wish.y = 0.0
	if wish.length() > 0.001:
		wish = wish.normalized()
		velocity.x = lerpf(velocity.x, wish.x * target_speed, minf(1.0, delta * 14.0))
		velocity.z = lerpf(velocity.z, wish.z * target_speed, minf(1.0, delta * 14.0))
	else:
		velocity.x = lerpf(velocity.x, 0.0, minf(1.0, delta * 12.0))
		velocity.z = lerpf(velocity.z, 0.0, minf(1.0, delta * 12.0))

	move_and_slide()

	# Void-fall failsafe: never allow player to fall forever (burial pit reaches y=-6.0)
	var void_y := -16.0 if allow_pit_fall else -5.5
	if global_position.y < void_y:
		global_position = _safe_spawn_pos
		velocity = Vector3.ZERO

	var eye_target := CROUCH_EYE_Y if crouching else STAND_EYE_Y
	if GameState.body_effects != null:
		eye_target = GameState.body_effects.get_eye_height(crouching)
	_head.position.y = lerpf(_head.position.y, eye_target, minf(1.0, delta * 12.0))

	# Drink camera roll wobble
	if _camera != null and GameState.item_manager != null:
		var target_roll := GameState.item_manager.get_drunk_roll()
		_camera.rotation.z = lerpf(_camera.rotation.z, target_roll, minf(1.0, delta * 8.0))

	var horiz_speed := Vector2(velocity.x, velocity.z).length()
	if _hands != null:
		_hands.update_motion(delta, horiz_speed, is_on_floor())

	_update_hover(blocked)

	# Basketball Q-hold charge update
	if _throw_charging:
		if blocked or held_item_type != "basketball" or is_seated or _knockdown_timer > 0.0:
			_throw_charging = false
			_throw_charge = 0.0
			throw_charge_changed.emit(0.0, false)
		elif not _is_key_down(KEY_Q):
			var pwr := _throw_charge
			_throw_charging = false
			_throw_charge = 0.0
			throw_charge_changed.emit(0.0, false)
			_throw_basketball(pwr)
		else:
			_throw_charge = minf(1.0, _throw_charge + delta / THROW_CHARGE_MAX_SEC)
			throw_charge_changed.emit(_throw_charge, true)

	# Continuous drag on Hi-Lo slider disc while LMB held
	if not blocked and _dragging_proxy != null and is_instance_valid(_dragging_proxy) and _ray != null and _ray.is_colliding():
		_dragging_proxy.drag_to_world(_ray.get_collision_point())

	# 15 Hz pose broadcast in multiplayer
	_pose_send_accum += delta
	if _pose_send_accum >= (1.0 / float(Config.NET["pose_hz"])):
		_pose_send_accum = 0.0
		if Net.has_method("send_local_pose"):
			Net.send_local_pose(global_position, rotation.y)

func _update_hover(blocked: bool) -> void:
	if blocked or _ray == null or not _ray.is_colliding():
		if _hovered_node != null:
			_hovered_node = null
			hover_changed.emit("", false)
		return
	var col := _ray.get_collider()
	var target := _find_interactable(col)
	if target is InteractProxy and _camera != null and not (target as InteractProxy).is_accessible_from(_camera.global_position):
		target = null
	if target != _hovered_node:
		_hovered_node = target
		if target != null:
			var label_text := str(target.call("get_interact_label")) if target.has_method("get_interact_label") else str(target.name)
			hover_changed.emit(label_text, true)
		else:
			hover_changed.emit("", false)

func _find_interactable(node: Object) -> Node:
	var cur := node as Node
	var depth := 0
	while cur != null and depth < 5:
		if cur.has_method("interact"):
			return cur
		cur = cur.get_parent()
		depth += 1
	return null

func _try_interact_or_use() -> void:
	if _hovered_node != null and _hovered_node.has_method("interact"):
		if _hands != null:
			_hands.trigger_poke()
		_hovered_node.call("interact", self)
		return
	if held_item_type == "bat":
		_swing_bat()
	elif held_item_type.begins_with("item:"):
		_use_held_active_item()
	elif _hands != null:
		_hands.trigger_poke()

func _equip_hotbar_slot(slot_idx: int) -> void:
	if GameState.item_manager == null:
		return
	var actives := GameState.item_manager.get_active_items()
	if slot_idx < 0 or slot_idx >= actives.size():
		return
	var entry: Dictionary = actives[slot_idx]
	var iid := str(entry["id"])
	var def := ItemRegistry.get_item(iid)
	pickup_item("item:" + iid, str(def.get("model_path", "")))
	held_item_uid = str(entry["uid"])

func _use_held_active_item() -> void:
	if not held_item_type.begins_with("item:") or GameState.item_manager == null:
		return
	var iid := held_item_type.substr(5)
	var ctx := {
		"uid": held_item_uid,
		"player_pos": global_position,
	}
	var cur := get_tree().current_scene
	if cur != null and cur.has_method("find_nearest_machine_id"):
		ctx["machine_id"] = str(cur.call("find_nearest_machine_id", global_position, float(ItemRegistry.TUNING["taser_range_m"])))
	if _hands != null and _hands.has_method("trigger_use_item"):
		_hands.trigger_use_item()
	var res := Net.request_use_item(iid, ctx)
	if bool(res.get("ok", false)):
		Audio.play_sfx("win")
		if bool(res.get("consumed", false)):
			held_item_type = ""
			held_item_scene = ""
			held_item_uid = ""
			if _hands != null:
				_hands.set_held_item("", "")
	elif res.has("error_key"):
		Audio.play_sfx("lose")
		var hud := cur.find_child("GameHUD", true, false) if cur != null else null
		if hud != null and hud.has_method("show_toast"):
			hud.call("show_toast", tr(str(res["error_key"])))

func _swing_bat() -> void:
	if _hands != null and _hands.has_method("trigger_swing"):
		_hands.trigger_swing()
	Audio.play_sfx("btn_press", 0.15)
	var forward := -_camera.global_transform.basis.z
	var origin := _camera.global_position
	var cur := get_tree().current_scene
	if cur != null and cur.has_method("on_player_bat_swing"):
		cur.call("on_player_bat_swing", origin, forward)
	# Also check hitting other players (remote PuppetAvatars) -> knock them down!
	if cur != null:
		var remotes = cur.get("_remote_avatars")
		if typeof(remotes) == TYPE_DICTIONARY:
			var best_pid := -1
			var best_dist := 3.6
			for pid in (remotes as Dictionary).keys():
				var av := (remotes as Dictionary)[pid] as Node3D
				if av == null or not is_instance_valid(av) or not av.visible:
					continue
				var target_pos := av.global_position + Vector3(0.0, 0.95, 0.0)
				var to_t := target_pos - origin
				var d := to_t.length()
				if d <= best_dist and d > 0.05:
					var aim := forward.normalized().dot(to_t.normalized())
					if aim >= 0.35:
						best_dist = d
						best_pid = int(pid)
			if best_pid > 0 and Net.has_method("request_bat_hit"):
				Net.request_bat_hit(best_pid, forward.normalized())
				Audio.play_sfx("win", 0.08)

func pickup_item(item_type: String, visual_path: String) -> void:
	if not held_item_type.is_empty() and held_item_type != item_type:
		if held_item_type == "basketball" or held_item_type == "bat" or held_item_type.begins_with("shop_item:"):
			drop_held_item()
	held_item_type = item_type
	held_item_scene = visual_path
	if _hands != null:
		var clean_id := item_type
		if clean_id.begins_with("shop_item:"):
			clean_id = clean_id.substr(10)
		elif clean_id.begins_with("item:"):
			clean_id = clean_id.substr(5)
		_hands.set_held_item(clean_id, visual_path)
	Audio.play_sfx("btn_press")

func clear_held_item() -> void:
	held_item_type = ""
	held_item_scene = ""
	held_item_uid = ""
	if _throw_charging:
		_throw_charging = false
		_throw_charge = 0.0
		throw_charge_changed.emit(0.0, false)
	if _hands != null:
		_hands.set_held_item("", "")

func drop_held_item() -> void:
	if held_item_type.is_empty():
		return
	var drop_type := held_item_type
	clear_held_item()
	var cur := get_tree().current_scene
	if drop_type.begins_with("shop_item:"):
		if cur != null and cur.has_method("on_player_drop_shop_item"):
			cur.call("on_player_drop_shop_item", self)
		return
	if drop_type.begins_with("item:"):
		Audio.play_sfx("key_click")
		return
	if cur != null and cur.has_method("spawn_dropped_item"):
		var drop_pos := _camera.global_position + (-_camera.global_transform.basis.z * 1.2)
		cur.call("spawn_dropped_item", drop_type, drop_pos, Vector3.ZERO)

func _throw_basketball(charge: float = 0.5) -> void:
	var pwr := clampf(charge, 0.0, 1.0)
	clear_held_item()
	if _hands != null and _hands.has_method("trigger_use_item"):
		_hands.trigger_use_item()
	var cur := get_tree().current_scene
	if cur != null and cur.has_method("spawn_dropped_item"):
		var forward := -_camera.global_transform.basis.z
		var drop_pos := _camera.global_position + forward * 1.05 + Vector3(0.0, 0.10, 0.0)
		var fwd_speed := lerpf(5.8, 17.8, pwr)
		var up_speed := lerpf(2.8, 7.6, pwr)
		cur.call("spawn_dropped_item", "basketball", drop_pos, forward * fwd_speed + Vector3(0.0, up_speed, 0.0))
	Audio.play_sfx("btn_press", lerpf(-0.15, 0.25, pwr))
