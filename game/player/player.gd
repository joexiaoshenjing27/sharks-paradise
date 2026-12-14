class_name PlayerController
extends CharacterBody3D

signal hover_changed(target_name: String, can_interact: bool)

const WALK_SPEED := 5.6
const SPRINT_SPEED := 8.8
const CROUCH_SPEED := 3.1
const JUMP_VEL := 6.6
const GRAVITY := 19.5
const STAND_EYE_Y := 1.62
const CROUCH_EYE_Y := 0.96
const SETTINGS_PATH := "user://settings.cfg"

var mouse_sensitivity: float = 0.0024
var invert_y: bool = false
var held_item_type: String = ""
var held_item_scene: String = ""

var _head: Node3D
var _camera: Camera3D
var _ray: RayCast3D
var _hands: ViewmodelHands
var _pitch: float = 0.0
var _jumps_left: int = 2
var _hovered_node: Node = null
var _pose_send_accum: float = 0.0

func _ready() -> void:
	_load_controls()
	_head = get_node("Head") as Node3D
	_camera = get_node("Head/Camera3D") as Camera3D
	_ray = get_node("Head/Camera3D/InteractRay") as RayCast3D
	_hands = get_node("Head/Camera3D/ViewmodelHands") as ViewmodelHands
	_camera.current = true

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

func _unhandled_input(event: InputEvent) -> void:
	if _is_blocked():
		return
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		if Input.get_mouse_mode() != Input.MOUSE_MODE_CAPTURED:
			Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
			return
		_try_interact_or_use()
	elif event is InputEventMouseMotion and Input.get_mouse_mode() == Input.MOUSE_MODE_CAPTURED:
		var mm := event as InputEventMouseMotion
		rotate_y(-mm.relative.x * mouse_sensitivity)
		var dy := mm.relative.y * mouse_sensitivity * (1.0 if invert_y else -1.0)
		_pitch = clampf(_pitch + dy, -1.42, 1.42)
		_head.rotation.x = _pitch
	elif event is InputEventKey and event.pressed and not event.echo:
		var k := event as InputEventKey
		if k.keycode == KEY_E:
			_try_interact_or_use()
		elif k.keycode == KEY_Q:
			drop_held_item()

func _physics_process(delta: float) -> void:
	var blocked := _is_blocked()
	var input_dir := Vector2.ZERO
	var crouching := false
	var sprinting := false

	if not blocked:
		if Input.is_key_pressed(KEY_W): input_dir.y -= 1.0
		if Input.is_key_pressed(KEY_S): input_dir.y += 1.0
		if Input.is_key_pressed(KEY_A): input_dir.x -= 1.0
		if Input.is_key_pressed(KEY_D): input_dir.x += 1.0
		input_dir = input_dir.normalized()
		crouching = Input.is_key_pressed(KEY_CTRL)
		sprinting = Input.is_key_pressed(KEY_SHIFT) and not crouching

	if is_on_floor():
		_jumps_left = 2
	else:
		velocity.y -= GRAVITY * delta

	if not blocked and Input.is_action_just_pressed("ui_accept") and _jumps_left > 0:
		velocity.y = JUMP_VEL
		_jumps_left -= 1

	var target_speed := CROUCH_SPEED if crouching else (SPRINT_SPEED if sprinting else WALK_SPEED)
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

	var eye_target := CROUCH_EYE_Y if crouching else STAND_EYE_Y
	_head.position.y = lerpf(_head.position.y, eye_target, minf(1.0, delta * 12.0))

	var horiz_speed := Vector2(velocity.x, velocity.z).length()
	if _hands != null:
		_hands.update_motion(delta, horiz_speed, is_on_floor())

	_update_hover(blocked)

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
	if _hands != null:
		_hands.trigger_poke()
	if _hovered_node != null and _hovered_node.has_method("interact"):
		_hovered_node.call("interact", self)
		return
	# Throw basketball if holding one
	if held_item_type == "basketball":
		_throw_basketball()

func pickup_item(item_type: String, visual_path: String) -> void:
	held_item_type = item_type
	held_item_scene = visual_path
	if _hands != null:
		_hands.set_held_item(item_type, visual_path)
	Audio.play_sfx("btn_press")

func drop_held_item() -> void:
	if held_item_type.is_empty():
		return
	var drop_type := held_item_type
	held_item_type = ""
	held_item_scene = ""
	if _hands != null:
		_hands.set_held_item("", "")
	var cur := get_tree().current_scene
	if cur != null and cur.has_method("spawn_dropped_item"):
		var drop_pos := _camera.global_position + (-_camera.global_transform.basis.z * 1.2)
		cur.call("spawn_dropped_item", drop_type, drop_pos, Vector3.ZERO)

func _throw_basketball() -> void:
	held_item_type = ""
	held_item_scene = ""
	if _hands != null:
		_hands.set_held_item("", "")
	var cur := get_tree().current_scene
	if cur != null and cur.has_method("spawn_dropped_item"):
		var forward := -_camera.global_transform.basis.z
		var drop_pos := _camera.global_position + forward * 1.0
		cur.call("spawn_dropped_item", "basketball", drop_pos, forward * 11.5 + Vector3(0.0, 3.8, 0.0))
	Audio.play_sfx("btn_press", 0.1)
