class_name ViewmodelHands
extends Node3D

const BASE_POS := Vector3(0.0, -0.32, -0.50)
const BASE_ROT := Vector3(-0.34, 0.0, 0.0)

const REST_L_POS := Vector3(-0.34, 0.0, 0.0)
const REST_R_POS := Vector3( 0.34, 0.0, 0.0)
const REST_L_ROT := Vector3(0.0, 0.24, -0.14)
const REST_R_ROT := Vector3(0.0, -0.24, 0.14)

var _hands_root: Node3D
var _hand_l: Node3D
var _hand_r: Node3D
var _skel_l: Skeleton3D
var _skel_r: Skeleton3D
var _item_socket_r: Node3D
var _center_socket: Node3D

var _held_id: String = ""
var _grip_archetype: String = "idle"
var _held_visual: Node3D = null
var _held_is_centered: bool = false

var _bob_t: float = 0.0
var _idle_t: float = 0.0
var _poke_t: float = 0.0
var _poke_uses_left: bool = false
var _swing_t: float = 0.0
var _use_t: float = 0.0
var _charge_amt: float = 0.0
var _sway_offset: Vector2 = Vector2.ZERO

var _last_color_hex: String = ""
var _skin_color: Color = Color("#EFA3B4")

var _cur_curl_l: float = 0.15
var _cur_curl_r: float = 0.15
var _cur_thumb_l: float = 0.15
var _cur_thumb_r: float = 0.15
var _cur_idx_ext_l: float = 0.0
var _cur_idx_ext_r: float = 0.0


func _ready() -> void:
	position = BASE_POS
	rotation = BASE_ROT
	scale = Vector3.ONE

	_center_socket = Node3D.new()
	_center_socket.name = "ItemSocket_Center"
	add_child(_center_socket)

	var model_path := "res://assets/models/hands_fp.glb"
	if not ResourceLoader.exists(model_path):
		model_path = "res://assets/models/fp_hands.glb"
	var sc: PackedScene = load(model_path)
	if sc != null:
		_hands_root = sc.instantiate() as Node3D
		add_child(_hands_root)
		_disable_shadows(_hands_root)
		_hand_l = _hands_root.find_child("Hand_L", true, false) as Node3D
		_hand_r = _hands_root.find_child("Hand_R", true, false) as Node3D
		if _hand_l != null:
			_skel_l = _find_skeleton(_hand_l)
		if _hand_r != null:
			_skel_r = _find_skeleton(_hand_r)
			_item_socket_r = _hand_r.find_child("ItemSocket_R", true, false) as Node3D

	var gs := get_node_or_null("/root/GameState")
	if gs != null:
		if gs.has_signal("state_changed"):
			gs.state_changed.connect(_sync_color_from_state)
		if gs.has_signal("appearance_changed"):
			gs.appearance_changed.connect(_sync_color_from_state)
	_sync_color_from_state()


func _find_skeleton(node: Node) -> Skeleton3D:
	if node is Skeleton3D:
		return node as Skeleton3D
	for c in node.get_children():
		var found := _find_skeleton(c)
		if found != null:
			return found
	return null


func _disable_shadows(node: Node) -> void:
	if node is GeometryInstance3D:
		(node as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	for c in node.get_children():
		_disable_shadows(c)


func _sync_color_from_state() -> void:
	if not is_inside_tree():
		return
	var gs := get_node_or_null("/root/GameState")
	if gs == null:
		return
	var hex: String = str(gs.get("local_color_hex"))
	if hex.is_empty():
		hex = "#EFA3B4"
	if hex != _last_color_hex:
		_last_color_hex = hex
		set_skin_color(Color(hex))


## Sync first-person viewmodel hands material ("PuppetBody") to player's chosen body color.
func set_skin_color(col: Color) -> void:
	_skin_color = col
	if _hands_root != null:
		_recolor_hands(_hands_root, col)


func _recolor_hands(node: Node, col: Color) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh != null:
			for s in range(mi.mesh.get_surface_count()):
				var m := mi.mesh.surface_get_material(s)
				if m != null and (m.resource_name == "PuppetBody" or m.resource_name == "PuppetPink"):
					var dup := m.duplicate() as StandardMaterial3D
					if dup != null:
						dup.albedo_color = col
						mi.set_surface_override_material(s, dup)
	for c in node.get_children():
		_recolor_hands(c, col)


func add_look_sway(delta_xy: Vector2) -> void:
	_sway_offset.x = clampf(_sway_offset.x - delta_xy.x * 0.00045, -0.028, 0.028)
	_sway_offset.y = clampf(_sway_offset.y + delta_xy.y * 0.00045, -0.022, 0.022)


func set_charge(amount: float) -> void:
	_charge_amt = clampf(amount, 0.0, 1.0)


func trigger_poke() -> void:
	_poke_t = 1.0
	# When right hand holds a right-hand item (like Drink/Chip/Gun/Bat), poke buttons with Hand_L!
	_poke_uses_left = (_grip_archetype in ["bottle_drink", "present_right", "pistol", "bat_swing"])


func trigger_swing() -> void:
	_swing_t = 1.0


func trigger_use_item() -> void:
	if _grip_archetype == "bat_swing":
		trigger_swing()
	else:
		_use_t = 1.0


func _normalize_item_id(raw_id: String) -> String:
	var s := raw_id.strip_edges().to_lower()
	if s.begins_with("item_"):
		s = s.substr(5)
	return s


func _resolve_grip_archetype(item_id: String) -> String:
	match item_id:
		"":
			return "idle"
		"bat", "baseball_bat":
			return "bat_swing"
		"basketball":
			return "two_hand_ball"
		"quota_gun", "taser":
			return "pistol"
		"drink":
			return "bottle_drink"
		"microphone", "mic":
			return "mic_handle"
		"camera":
			return "camera_two_hand"
		"golden_chip", "angels_reel", "devils_reel", "time_machine":
			return "present_right"
		"mystery_box", "holy_statue", "stake_holder", "insurance", "gamblers_confidence", "bonus_draw", "shop_item":
			return "two_hand_cradle"
		_:
			return "present_right"


func set_held_item(item_id: String, visual_scene_path: String = "") -> void:
	_held_id = _normalize_item_id(item_id)
	_grip_archetype = _resolve_grip_archetype(_held_id)
	_charge_amt = 0.0

	if _held_visual != null:
		_held_visual.queue_free()
		_held_visual = null

	if _held_id.is_empty():
		return

	var path := visual_scene_path
	if path.is_empty():
		var candidate := "res://assets/models/item_%s.glb" % _held_id
		if ResourceLoader.exists(candidate):
			path = candidate
		else:
			var alt := "res://assets/models/%s.glb" % _held_id
			if ResourceLoader.exists(alt):
				path = alt

	if path.is_empty() or not ResourceLoader.exists(path):
		return

	var sc: PackedScene = load(path)
	if sc == null:
		return

	_held_visual = sc.instantiate() as Node3D
	if _held_visual == null:
		return
	_disable_shadows(_held_visual)

	_held_is_centered = (_grip_archetype in ["two_hand_ball", "two_hand_cradle", "camera_two_hand", "mic_handle"])
	var parent_socket: Node3D = _center_socket if (_held_is_centered or _item_socket_r == null) else _item_socket_r
	parent_socket.add_child(_held_visual)

	# Tune per-archetype held visual offset/scale so items sit crisply inside the clay paws
	match _grip_archetype:
		"two_hand_ball":
			_held_visual.position = Vector3(0.0, 0.08, -0.04)
			_held_visual.scale = Vector3(0.55, 0.55, 0.55)
		"two_hand_cradle":
			_held_visual.position = Vector3(0.0, 0.06, -0.02)
			_held_visual.scale = Vector3(0.62, 0.62, 0.62)
		"camera_two_hand":
			_held_visual.position = Vector3(0.0, 0.10, 0.02)
			_held_visual.scale = Vector3(0.70, 0.70, 0.70)
		"mic_handle":
			_held_visual.position = Vector3(0.02, 0.04, 0.02)
			_held_visual.rotation_degrees = Vector3(-12.0, 0.0, 8.0)
			_held_visual.scale = Vector3(0.75, 0.75, 0.75)
		"bat_swing":
			_held_visual.position = Vector3(-0.01, -0.14, 0.02)
			_held_visual.rotation_degrees = Vector3(22.0, 0.0, -18.0)
			_held_visual.scale = Vector3(0.76, 0.76, 0.76)
		"pistol":
			_held_visual.position = Vector3(0.0, 0.05, -0.04)
			_held_visual.rotation_degrees = Vector3(0.0, 180.0, 0.0)
			_held_visual.scale = Vector3(0.75, 0.75, 0.75)
		"bottle_drink":
			_held_visual.position = Vector3(0.0, 0.04, 0.0)
			_held_visual.rotation_degrees = Vector3(-8.0, 0.0, 14.0)
			_held_visual.scale = Vector3(0.72, 0.72, 0.72)
		"present_right":
			_held_visual.position = Vector3(0.0, 0.11, 0.0)
			_held_visual.scale = Vector3(0.65, 0.65, 0.65)


func update_motion(delta: float, move_speed: float, on_floor: bool, mouse_delta: Vector2 = Vector2.ZERO) -> void:
	_sync_color_from_state()
	if mouse_delta.length_squared() > 0.0:
		add_look_sway(mouse_delta)

	_idle_t += delta
	var moving := (move_speed > 0.3 and on_floor)
	if moving:
		_bob_t += delta * clampf(move_speed * 1.9, 4.5, 13.5)
	else:
		_bob_t += delta * 1.8

	var bob_amp := 0.016 if moving else 0.006
	var bx := cos(_bob_t * 0.5) * bob_amp * 0.85
	var by := absf(sin(_bob_t)) * bob_amp

	# Smoothly decay look sway inertia
	_sway_offset = _sway_offset.lerp(Vector2.ZERO, minf(1.0, delta * 10.0))

	# Advance one-shot action curves
	_poke_t = maxf(0.0, _poke_t - delta * 5.2)
	_swing_t = maxf(0.0, _swing_t - delta * 2.8)
	_use_t = maxf(0.0, _use_t - delta * 2.6)

	var poke_curve := sin(_poke_t * PI)
	var use_curve := sin(_use_t * PI)

	# Swing curve: crisp windup back-right -> fast cross-screen smash -> smooth recovery
	var swing_yaw := 0.0
	var swing_pitch := 0.0
	var swing_roll := 0.0
	var swing_lunge := 0.0
	if _swing_t > 0.0:
		var u := 1.0 - _swing_t # 0..1
		if u < 0.22:
			var w := u / 0.22
			swing_yaw = lerpf(0.0, -0.58, w)
			swing_pitch = lerpf(0.0, 0.28, w)
			swing_roll = lerpf(0.0, -0.35, w)
		elif u < 0.56:
			var w := (u - 0.22) / 0.34
			swing_yaw = lerpf(-0.58, 1.55, w)
			swing_pitch = lerpf(0.28, -0.42, w)
			swing_roll = lerpf(-0.35, 0.95, w)
			swing_lunge = sin(w * PI) * 0.22
		else:
			var w := (u - 0.56) / 0.44
			swing_yaw = lerpf(1.55, 0.0, w)
			swing_pitch = lerpf(-0.42, 0.0, w)
			swing_roll = lerpf(0.95, 0.0, w)

	# Root motion (bob + mouse inertia + basketball charge/throw)
	var root_offset := Vector3(bx + _sway_offset.x, -by + _sway_offset.y, 0.0)
	if _grip_archetype == "two_hand_ball":
		root_offset.z += _charge_amt * 0.10 - use_curve * 0.16
		root_offset.y -= _charge_amt * 0.06
	elif _grip_archetype == "camera_two_hand":
		root_offset.y += use_curve * 0.14
		root_offset.z += use_curve * 0.08
	position = BASE_POS + root_offset

	# Gentle idle spin for presented relic/chip items hovering above right palm
	if _held_visual != null and _grip_archetype == "present_right":
		_held_visual.rotation.y += delta * 0.9

	# Determine target poses & curls for all 8 grip archetypes
	var l_pos := REST_L_POS
	var r_pos := REST_R_POS
	var l_rot := REST_L_ROT
	var r_rot := REST_R_ROT
	var curl_l := 0.15
	var curl_r := 0.15
	var thumb_l := 0.15
	var thumb_r := 0.15
	var idx_ext_l := 0.0
	var idx_ext_r := 0.0

	match _grip_archetype:
		"idle":
			var breath := sin(_idle_t * 1.8) * 0.006
			l_pos = REST_L_POS + Vector3(0.0, breath, 0.0)
			r_pos = REST_R_POS + Vector3(0.0, -breath, 0.0)
		"bat_swing":
			l_pos = Vector3(-0.36, -0.05, 0.04)
			l_rot = Vector3(0.0, 0.24, -0.14)
			r_pos = Vector3(0.30 - swing_lunge * 0.45, -0.02, -0.08 - swing_lunge)
			r_rot = Vector3(deg_to_rad(-18.0) + swing_pitch, deg_to_rad(-18.0) + swing_yaw, deg_to_rad(28.0) + swing_roll)
			curl_l = 0.25
			curl_r = 0.96
			thumb_r = 0.80
		"two_hand_ball":
			l_pos = Vector3(-0.18, 0.06, -0.04)
			r_pos = Vector3( 0.18, 0.06, -0.04)
			l_rot = Vector3(deg_to_rad(8.0), deg_to_rad(56.0), deg_to_rad(-12.0))
			r_rot = Vector3(deg_to_rad(8.0), deg_to_rad(-56.0), deg_to_rad(12.0))
			curl_l = 0.42
			curl_r = 0.42
		"two_hand_cradle":
			l_pos = Vector3(-0.19, 0.02, -0.02)
			r_pos = Vector3( 0.19, 0.02, -0.02)
			l_rot = Vector3(deg_to_rad(-18.0), deg_to_rad(42.0), deg_to_rad(-22.0))
			r_rot = Vector3(deg_to_rad(-18.0), deg_to_rad(-42.0), deg_to_rad(22.0))
			curl_l = 0.30
			curl_r = 0.30
		"pistol":
			l_pos = Vector3(-0.36, -0.04, 0.0)
			r_pos = Vector3(0.16, 0.07, 0.02 + use_curve * 0.06)
			r_rot = Vector3(deg_to_rad(22.0) + use_curve * 0.28, deg_to_rad(-12.0), deg_to_rad(6.0))
			curl_l = 0.40
			curl_r = 0.95
			thumb_r = 0.70
			idx_ext_r = 0.35
		"bottle_drink":
			l_pos = REST_L_POS
			r_pos = Vector3(0.22, 0.02 + use_curve * 0.16, 0.04 - use_curve * 0.04)
			r_rot = Vector3(deg_to_rad(14.0) + use_curve * 0.75, deg_to_rad(-36.0), deg_to_rad(12.0))
			curl_r = 0.88
			thumb_r = 0.65
		"mic_handle":
			var beat := sin(_idle_t * 10.0) * 0.014 * use_curve
			l_pos = Vector3(-0.16, 0.12 + beat, -0.02)
			r_pos = Vector3( 0.08, -0.02 + beat * 0.5, 0.0)
			l_rot = Vector3(deg_to_rad(10.0), deg_to_rad(44.0), deg_to_rad(-18.0))
			r_rot = Vector3(deg_to_rad(18.0), deg_to_rad(-22.0), deg_to_rad(10.0))
			curl_l = 0.25
			curl_r = 0.90
			thumb_r = 0.70
		"camera_two_hand":
			l_pos = Vector3(-0.16, 0.10, 0.02)
			r_pos = Vector3( 0.16, 0.10, 0.02)
			l_rot = Vector3(deg_to_rad(12.0), deg_to_rad(48.0), deg_to_rad(-10.0))
			r_rot = Vector3(deg_to_rad(12.0), deg_to_rad(-48.0), deg_to_rad(10.0))
			curl_l = 0.70
			curl_r = 0.70
			idx_ext_r = 0.55 if use_curve > 0.1 else 0.0
		"present_right":
			l_pos = REST_L_POS
			r_pos = Vector3(0.26, 0.04, -0.02 - use_curve * 0.15)
			r_rot = Vector3(deg_to_rad(-24.0), deg_to_rad(-24.0), deg_to_rad(14.0))
			curl_r = 0.36

	# Apply button poke lunge (Hand_L when holding right-hand item, else Hand_R!)
	if poke_curve > 0.001:
		if _poke_uses_left:
			l_pos += Vector3(0.14 * poke_curve, 0.11 * poke_curve, -0.18 * poke_curve)
			l_rot += Vector3(-0.22 * poke_curve, -0.16 * poke_curve, 0.0)
			curl_l = lerpf(curl_l, 0.60, poke_curve)
			idx_ext_l = poke_curve
		else:
			r_pos += Vector3(-0.11 * poke_curve, 0.09 * poke_curve, -0.18 * poke_curve)
			r_rot += Vector3(-0.22 * poke_curve, 0.16 * poke_curve, 0.0)
			curl_r = lerpf(curl_r, 0.60, poke_curve)
			idx_ext_r = poke_curve

	var lerp_w := minf(1.0, delta * 15.0)
	if _hand_l != null:
		_hand_l.position = _hand_l.position.lerp(l_pos, lerp_w)
		_hand_l.rotation = _hand_l.rotation.lerp(l_rot, lerp_w)
	if _hand_r != null:
		_hand_r.position = _hand_r.position.lerp(r_pos, lerp_w)
		_hand_r.rotation = _hand_r.rotation.lerp(r_rot, lerp_w)

	_cur_curl_l = lerpf(_cur_curl_l, curl_l, lerp_w)
	_cur_curl_r = lerpf(_cur_curl_r, curl_r, lerp_w)
	_cur_thumb_l = lerpf(_cur_thumb_l, thumb_l, lerp_w)
	_cur_thumb_r = lerpf(_cur_thumb_r, thumb_r, lerp_w)
	_cur_idx_ext_l = lerpf(_cur_idx_ext_l, idx_ext_l, minf(1.0, delta * 20.0))
	_cur_idx_ext_r = lerpf(_cur_idx_ext_r, idx_ext_r, minf(1.0, delta * 20.0))

	_apply_hand_curl(_skel_l, _cur_curl_l, _cur_thumb_l, _cur_idx_ext_l)
	_apply_hand_curl(_skel_r, _cur_curl_r, _cur_thumb_r, _cur_idx_ext_r)


func _apply_hand_curl(skel: Skeleton3D, curl: float, thumb_curl: float, index_extend: float) -> void:
	if skel == null:
		return
	var f1_c := lerpf(curl, -0.15, index_extend)
	_set_bone_bend(skel, "F1_1", f1_c * 0.65)
	_set_bone_bend(skel, "F1_2", f1_c * 0.80)
	_set_bone_bend(skel, "F2_1", curl * 0.65)
	_set_bone_bend(skel, "F2_2", curl * 0.85)
	_set_bone_bend(skel, "F3_1", curl * 0.65)
	_set_bone_bend(skel, "F3_2", curl * 0.85)
	_set_bone_bend(skel, "Thumb_1", thumb_curl * 0.55)
	_set_bone_bend(skel, "Thumb_2", thumb_curl * 0.65)


func _set_bone_bend(skel: Skeleton3D, bone_name: String, rad: float) -> void:
	var idx := skel.find_bone(bone_name)
	if idx < 0:
		return
	var rest_rot: Quaternion = skel.get_bone_rest(idx).basis.get_rotation_quaternion()
	var bend := Quaternion(Vector3.RIGHT, -rad)
	skel.set_bone_pose_rotation(idx, rest_rot * bend)
