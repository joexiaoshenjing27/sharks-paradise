class_name ViewmodelHands
extends Node3D

var _hands_root: Node3D
var _hand_l: Node3D
var _hand_r: Node3D
var _r_index: Node3D
var _bob_t: float = 0.0
var _poke_t: float = 0.0
var _held_type: String = "" # "" | "basketball" | "bat"
var _held_visual: Node3D = null

const BASE_POS := Vector3(0.0, -0.34, -0.56)
const BASE_ROT := Vector3(-0.36, 0.0, 0.0)

func _ready() -> void:
	position = BASE_POS
	rotation = BASE_ROT
	scale = Vector3(1.15, 1.15, 1.15)
	var sc: PackedScene = load("res://assets/models/hands_fp.glb")
	if sc != null:
		_hands_root = sc.instantiate()
		add_child(_hands_root)
		_disable_shadows(_hands_root)
		_hand_l = _hands_root.find_child("Hand_L", true, false)
		_hand_r = _hands_root.find_child("Hand_R", true, false)
		if _hand_r != null:
			_r_index = _hand_r.find_child("Finger1_1", true, false)

func _disable_shadows(node: Node) -> void:
	if node is GeometryInstance3D:
		(node as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	for c in node.get_children():
		_disable_shadows(c)

func trigger_poke() -> void:
	_poke_t = 1.0

func set_held_item(item_type: String, visual_scene_path: String = "") -> void:
	_held_type = item_type
	if _held_visual != null:
		_held_visual.queue_free()
		_held_visual = null
	if not item_type.is_empty() and not visual_scene_path.is_empty() and ResourceLoader.exists(visual_scene_path):
		var sc: PackedScene = load(visual_scene_path)
		if sc != null:
			_held_visual = sc.instantiate()
			if item_type == "basketball":
				_held_visual.position = Vector3(0.0, 0.05, -0.05)
				_held_visual.scale = Vector3(0.55, 0.55, 0.55)
			elif item_type == "bat":
				_held_visual.position = Vector3(0.28, 0.02, -0.04)
				_held_visual.rotation_degrees = Vector3(-18.0, 0.0, 12.0)
				_held_visual.scale = Vector3(0.75, 0.75, 0.75)
			add_child(_held_visual)

func update_motion(delta: float, move_speed: float, on_floor: bool) -> void:
	if move_speed > 0.3 and on_floor:
		_bob_t += delta * minf(12.0, move_speed * 1.9)
	else:
		_bob_t += delta * 1.6
	var bob_amp := 0.016 if (move_speed > 0.3 and on_floor) else 0.005
	var bx := cos(_bob_t * 0.5) * bob_amp * 0.65
	var by := absf(sin(_bob_t)) * bob_amp

	_poke_t = maxf(0.0, _poke_t - delta * 5.5)
	var poke_curve := sin(_poke_t * PI)

	position = BASE_POS + Vector3(bx, -by, 0.0)
	if _hand_l != null and _hand_r != null:
		if _held_type == "basketball":
			_hand_l.position = _hand_l.position.lerp(Vector3(-0.18, 0.02, -0.04), delta * 12.0)
			_hand_r.position = _hand_r.position.lerp(Vector3(0.18, 0.02, -0.04), delta * 12.0)
		elif _held_type == "bat":
			_hand_l.position = _hand_l.position.lerp(Vector3(-0.34, -0.02, 0.0), delta * 12.0)
			_hand_r.position = _hand_r.position.lerp(Vector3(0.26, 0.04, -0.06 - poke_curve * 0.14), delta * 14.0)
		else:
			_hand_l.position = _hand_l.position.lerp(Vector3(-0.34, 0.0, 0.0), delta * 12.0)
			_hand_r.position = _hand_r.position.lerp(Vector3(0.34 - poke_curve * 0.10, poke_curve * 0.05, -poke_curve * 0.14), delta * 16.0)
		if _r_index != null:
			_r_index.rotation.x = lerpf(_r_index.rotation.x, 0.12 - poke_curve * 0.55, delta * 18.0)
