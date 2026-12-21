class_name PuppetAvatar
extends Node3D

const HAT_PATHS := {
	"top_hat": "res://assets/models/hat_top_hat.glb",
	"crown": "res://assets/models/hat_crown.glb",
	"cowboy_hat": "res://assets/models/hat_cowboy.glb",
	"cowboy": "res://assets/models/hat_cowboy.glb",
	"fez": "res://assets/models/hat_fez.glb",
	"propeller_cap": "res://assets/models/hat_propeller.glb",
	"propeller": "res://assets/models/hat_propeller.glb",
	"banana_peel": "res://assets/models/hat_banana.glb",
	"banana": "res://assets/models/hat_banana.glb",
	"bunny_hood": "res://assets/models/hat_bunny.glb",
	"bunny": "res://assets/models/hat_bunny.glb",
	"beanie": "res://assets/models/hat_beanie.glb",
	"shark_fin": "res://assets/models/hat_shark_fin.glb",
	"visor": "res://assets/models/hat_visor.glb",
	"cap": "res://assets/models/hat_cap.glb",
	"cap_red": "res://assets/models/hat_cap.glb",
}

const OUTFIT_PATHS := {
	"tux_vest": "res://assets/models/outfit_tux_vest.glb",
	"star_tunic": "res://assets/models/outfit_star_tunic.glb",
	"suit_jacket": "res://assets/models/outfit_suit_jacket.glb",
	"pirate_coat": "res://assets/models/outfit_pirate_coat.glb",
	"cloak_cape": "res://assets/models/outfit_cloak.glb",
	"cloak": "res://assets/models/outfit_cloak.glb",
	"dealer_suit": "res://assets/models/outfit_dealer.glb",
	"dealer": "res://assets/models/outfit_dealer.glb",
	"tracksuit": "res://assets/models/outfit_tracksuit.glb",
}

const FACE_ACC_PATHS := {
	"monocle": "res://assets/models/acc_monocle.glb",
	"handlebar_mustache": "res://assets/models/acc_mustache.glb",
	"mustache": "res://assets/models/acc_mustache.glb",
	"round_glasses": "res://assets/models/acc_round_glasses.glb",
	"shades": "res://assets/models/acc_shades.glb",
	"spiky_party_glasses": "res://assets/models/acc_party_glasses.glb",
	"party_glasses": "res://assets/models/acc_party_glasses.glb",
	"eyepatch": "res://assets/models/eyepatch.glb",
}

const NECK_ACC_PATHS := {
	"bowtie": "res://assets/models/acc_bowtie.glb",
	"gold_chain": "res://assets/models/acc_gold_chain.glb",
}

const HEAD_STAND_Y := 0.94
const HEAD_ROLL_Y := 0.00
const HAND_STAND_POS_L := Vector3(-0.43, 0.72, 0.14)
const HAND_STAND_POS_R := Vector3( 0.43, 0.72, 0.14)
const HAND_ROLL_POS_L := Vector3(-0.38, 0.28, 0.14)
const HAND_ROLL_POS_R := Vector3( 0.38, 0.28, 0.14)

var peer_id: int = 0
var player_name: String = ""
var body_color: Color = Color("#EFA3B4")
var hat_id: String = "none"
var outfit_id: String = "none"
var accessory_id: String = "none"
var neck_accessory_id: String = "none"

var has_eye: bool = true
var has_mouth: bool = true
var has_body: bool = true

var _model: Node3D
var _puppet_root: Node3D
var _torso: Node3D
var _head: Node3D
var _hand_l: Node3D
var _hand_r: Node3D

var _eye_l: Node3D
var _eye_r: Node3D
var _pupil_l: Node3D
var _pupil_r: Node3D
var _eye_x_l: Node3D
var _brow_l: Node3D
var _brow_r: Node3D
var _mouth: Node3D
var _mouth_lip: Node3D
var _mouth_inner: Node3D

var _hat_anchor: Node3D
var _outfit_anchor: Node3D
var _face_anchor: Node3D
var _neck_anchor: Node3D
var _item_anchor_r: Node3D

var _hat_node: Node3D
var _propeller_blades: Node3D
var _outfit_node: Node3D
var _face_acc_node: Node3D
var _neck_acc_node: Node3D
var _held_item_node: Node3D
var _name_lbl: Label3D

var _pupil_l_base: Vector3 = Vector3.ZERO
var _pupil_r_base: Vector3 = Vector3.ZERO
var _brow_l_base_pos: Vector3 = Vector3.ZERO
var _brow_r_base_pos: Vector3 = Vector3.ZERO
var _brow_l_base_rot: Vector3 = Vector3.ZERO
var _brow_r_base_rot: Vector3 = Vector3.ZERO
var _hand_l_base_rot: Vector3 = Vector3.ZERO
var _hand_r_base_rot: Vector3 = Vector3.ZERO

var _hop_t: float = 0.0
var _idle_t: float = 0.0
var _blink_timer: float = 2.8
var _blink_phase: float = 0.0
var _gaze_timer: float = 2.0
var _gaze_target: Vector2 = Vector2.ZERO
var _gaze_current: Vector2 = Vector2.ZERO
var _talk_level: float = 0.0
var _talk_smoothed: float = 0.0
var _expression: String = "neutral"

var _ragdoll_timer: float = 0.0
var _ragdoll_duration: float = 1.6
var _ragdoll_vel: Vector3 = Vector3.ZERO
var _ragdoll_offset: Vector3 = Vector3.ZERO

var _pose_buffer: Array[Dictionary] = [] # {t, pos, rot_y}
var _remote_mode: bool = false
var _collider_body: StaticBody3D = null
var _collider_shape: CollisionShape3D = null
var _is_seated: bool = false


func _ready() -> void:
	var model_path := "res://assets/models/puppet.glb"
	if not ResourceLoader.exists(model_path):
		model_path = "res://assets/models/puppet_base.glb"
	var scene: PackedScene = load(model_path)
	if scene != null:
		_model = scene.instantiate()
		add_child(_model)
		_puppet_root = _model.find_child("PuppetRoot", true, false) as Node3D
		if _puppet_root == null:
			_puppet_root = _model
		_torso = _model.find_child("Torso", true, false) as Node3D
		_head = _model.find_child("Head", true, false) as Node3D
		_hand_l = _model.find_child("Hand_L", true, false) as Node3D
		_hand_r = _model.find_child("Hand_R", true, false) as Node3D

		_eye_l = _model.find_child("Eye_L", true, false) as Node3D
		_eye_r = _model.find_child("Eye_R", true, false) as Node3D
		_pupil_l = _model.find_child("Pupil_L", true, false) as Node3D
		_pupil_r = _model.find_child("Pupil_R", true, false) as Node3D
		_eye_x_l = _model.find_child("EyeX_L", true, false) as Node3D
		_brow_l = _model.find_child("Brow_L", true, false) as Node3D
		_brow_r = _model.find_child("Brow_R", true, false) as Node3D
		_mouth = _model.find_child("Mouth", true, false) as Node3D
		_mouth_lip = _model.find_child("MouthLip", true, false) as Node3D
		_mouth_inner = _model.find_child("MouthInner", true, false) as Node3D

		_hat_anchor = _model.find_child("HatAnchor", true, false) as Node3D
		_outfit_anchor = _model.find_child("OutfitAnchor", true, false) as Node3D
		_face_anchor = _model.find_child("FaceAnchor", true, false) as Node3D
		_neck_anchor = _model.find_child("NeckAnchor", true, false) as Node3D
		_item_anchor_r = _model.find_child("ItemAnchor_R", true, false) as Node3D

		if _pupil_l != null:
			_pupil_l_base = _pupil_l.position
		if _pupil_r != null:
			_pupil_r_base = _pupil_r.position
		if _brow_l != null:
			_brow_l_base_pos = _brow_l.position
			_brow_l_base_rot = _brow_l.rotation
		if _brow_r != null:
			_brow_r_base_pos = _brow_r.position
			_brow_r_base_rot = _brow_r.rotation
		if _hand_l != null:
			_hand_l_base_rot = _hand_l.rotation
		if _hand_r != null:
			_hand_r_base_rot = _hand_r.rotation

		# Prepare hidden-by-default shredder & talk overlays
		if _eye_x_l != null:
			_eye_x_l.scale = Vector3.ONE
			_eye_x_l.visible = false
		if _mouth_inner != null:
			_mouth_inner.scale = Vector3.ONE
			_mouth_inner.visible = false

		_apply_perf(_model)

	_name_lbl = Label3D.new()
	if ClassDB.class_exists("Label3D"):
		_name_lbl.font = UiFonts.main_font()
	_name_lbl.font_size = 42
	_name_lbl.pixel_size = 0.004
	_name_lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_name_lbl.modulate = Color.WHITE
	_name_lbl.outline_size = 8
	_name_lbl.outline_modulate = Color("#0F0C18")
	_name_lbl.position = Vector3(0.0, 2.05, 0.0)
	_name_lbl.visible = not player_name.is_empty()
	_name_lbl.text = player_name
	add_child(_name_lbl)

	# Desync idle/blink phases slightly per puppet
	_idle_t = float(abs(get_instance_id()) % 100) * 0.13
	_blink_timer = 1.8 + float(abs(get_instance_id()) % 25) * 0.12

	apply_cosmetics(body_color, hat_id, outfit_id, accessory_id, neck_accessory_id)
	set_body_parts(has_eye, has_mouth, has_body)

	# Solid Layer-1 capsule collider so players collide with each other & can be hit
	_collider_body = StaticBody3D.new()
	_collider_body.name = "PuppetCollider"
	_collider_body.collision_layer = ColliderUtil.PROP_LAYER
	_collider_body.collision_mask = 0
	_collider_shape = CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.34
	cap.height = 1.60
	_collider_shape.shape = cap
	_collider_shape.position = Vector3(0.0, 0.80, 0.0)
	_collider_body.add_child(_collider_shape)
	add_child(_collider_body)

	var net_node := get_node_or_null("/root/Net")
	if net_node != null and net_node.has_signal("player_knocked_down"):
		net_node.player_knocked_down.connect(_on_net_knockdown)


func _on_net_knockdown(target_pid: int, hit_dir: Vector3, _by_pid: int) -> void:
	if peer_id > 0 and target_pid == peer_id:
		set_expression("panic")
		var local_dir := global_transform.basis.inverse() * hit_dir
		local_dir.y = 0.55
		trigger_ragdoll(2.4, local_dir.normalized() * 4.5)


func set_seated(seated: bool) -> void:
	_is_seated = seated
	if _collider_shape != null:
		_collider_shape.disabled = seated or not visible
	if _model != null:
		_model.position.y = -0.18 if seated else 0.0


func set_collider_enabled(enabled: bool) -> void:
	if _collider_shape != null:
		_collider_shape.disabled = not enabled or _is_seated


func set_display_name(n: String) -> void:
	player_name = n
	if _name_lbl != null:
		_name_lbl.text = n
		_name_lbl.visible = not n.is_empty()


## Phase-1 backward-compatible entrypoint.
func apply_appearance(col: Color, hat: String) -> void:
	apply_cosmetics(col, hat, outfit_id, accessory_id, neck_accessory_id)


## Full Wave-2 cosmetic entrypoint (Contract 6.3 D).
func apply_cosmetics(
	col: Color,
	hat: String,
	outfit: String = "",
	accessory: String = "",
	neck_accessory: String = ""
) -> void:
	body_color = col
	hat_id = hat if not hat.is_empty() else "none"
	if not outfit.is_empty():
		outfit_id = outfit
	if not accessory.is_empty():
		if NECK_ACC_PATHS.has(accessory) and neck_accessory.is_empty():
			neck_accessory_id = accessory
			accessory_id = "none"
		else:
			accessory_id = accessory
	if not neck_accessory.is_empty():
		neck_accessory_id = neck_accessory

	if _model != null:
		_recolor(_model, col)
		_apply_perf(_model)

	# 1. Hat
	_hat_node = _replace_attachment(_hat_node, _hat_anchor, HAT_PATHS.get(hat_id, ""))
	_propeller_blades = _hat_node.find_child("PropellerBlades", true, false) as Node3D if _hat_node != null else null

	# 2. Draped Conical Outfit
	_outfit_node = _replace_attachment(_outfit_node, _outfit_anchor, OUTFIT_PATHS.get(outfit_id, ""))

	# 3. Face Accessory (Monocle, Mustache, Glasses, Shades, Party Glasses)
	_face_acc_node = _replace_attachment(_face_acc_node, _face_anchor, FACE_ACC_PATHS.get(accessory_id, ""))

	# 4. Neck Accessory (Bowtie, Gold Chain)
	_neck_acc_node = _replace_attachment(_neck_acc_node, _neck_anchor, NECK_ACC_PATHS.get(neck_accessory_id, ""))


func set_body_parts(eye_ok: bool, mouth_ok: bool, body_ok: bool) -> void:
	has_eye = eye_ok
	has_mouth = mouth_ok
	has_body = body_ok

	if _pupil_l != null:
		_pupil_l.visible = has_eye
	if _eye_x_l != null:
		_eye_x_l.scale = Vector3.ONE
		_eye_x_l.visible = not has_eye

	if _mouth != null:
		_mouth.visible = has_mouth

	if _torso != null:
		_torso.visible = has_body

	if _head != null:
		_head.position.y = HEAD_STAND_Y if has_body else HEAD_ROLL_Y

	if _hand_l != null:
		_hand_l.position = HAND_STAND_POS_L if has_body else HAND_ROLL_POS_L
	if _hand_r != null:
		_hand_r.position = HAND_STAND_POS_R if has_body else HAND_ROLL_POS_R

	if _name_lbl != null:
		_name_lbl.position.y = 2.05 if has_body else 1.15


func apply_body_parts(eye_ok: bool, mouth_ok: bool, body_ok: bool) -> void:
	set_body_parts(eye_ok, mouth_ok, body_ok)


func set_talking(level: float) -> void:
	_talk_level = clampf(level, 0.0, 1.0)


func set_expression(mode: String) -> void:
	_expression = mode if not mode.is_empty() else "neutral"


func set_held_item(visual_scene_path: String) -> void:
	_held_item_node = _replace_attachment(_held_item_node, _item_anchor_r, visual_scene_path)


func trigger_ragdoll(duration: float = 1.6, launch_dir: Vector3 = Vector3.ZERO) -> void:
	_ragdoll_duration = maxf(0.4, duration)
	_ragdoll_timer = _ragdoll_duration
	_ragdoll_vel = launch_dir if launch_dir.length() > 0.01 else Vector3(0.0, 3.2, -2.5)
	_ragdoll_offset = Vector3.ZERO


func _replace_attachment(existing: Node3D, anchor: Node3D, res_path: String) -> Node3D:
	if existing != null:
		existing.queue_free()
	if anchor == null or res_path.is_empty() or not ResourceLoader.exists(res_path):
		return null
	var sc: PackedScene = load(res_path)
	if sc == null:
		return null
	var inst := sc.instantiate() as Node3D
	if inst != null:
		anchor.add_child(inst)
		_apply_perf(inst)
	return inst


func _recolor(node: Node, col: Color) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh != null:
			for s in range(mi.mesh.get_surface_count()):
				var m := mi.mesh.surface_get_material(s)
				if m != null and m.resource_name == "PuppetBody":
					var dup := m.duplicate() as StandardMaterial3D
					if dup != null:
						dup.albedo_color = col
						mi.set_surface_override_material(s, dup)
	for c in node.get_children():
		_recolor(c, col)


func _apply_perf(node: Node) -> void:
	if node is GeometryInstance3D:
		var gi := node as GeometryInstance3D
		gi.visibility_range_end = 22.0
		gi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	for c in node.get_children():
		_apply_perf(c)


func push_remote_pose(pos: Vector3, rot_y: float) -> void:
	_remote_mode = true
	var now := Time.get_ticks_msec()
	_pose_buffer.append({"t": now, "pos": pos, "rot_y": rot_y})
	while _pose_buffer.size() > 16:
		_pose_buffer.pop_front()


func _process(delta: float) -> void:
	if _collider_shape != null:
		_collider_shape.disabled = (not visible) or _is_seated or (_ragdoll_timer > 0.0)
	var speed := 0.0
	if _remote_mode and _pose_buffer.size() >= 2:
		var cfg := get_node_or_null("/root/Config")
		var buf_ms := int(cfg.NET["pose_buffer_ms"]) if cfg != null else 100
		var render_t := Time.get_ticks_msec() - buf_ms
		var a: Dictionary = _pose_buffer[0]
		var b: Dictionary = _pose_buffer[_pose_buffer.size() - 1]
		for i in range(_pose_buffer.size() - 1):
			if int(_pose_buffer[i]["t"]) <= render_t and int(_pose_buffer[i + 1]["t"]) >= render_t:
				a = _pose_buffer[i]
				b = _pose_buffer[i + 1]
				break
		var dt_ms := maxf(1.0, float(int(b["t"]) - int(a["t"])))
		var alpha := clampf(float(render_t - int(a["t"])) / dt_ms, 0.0, 1.0)
		var target_pos: Vector3 = (a["pos"] as Vector3).lerp(b["pos"] as Vector3, alpha)
		speed = global_position.distance_to(target_pos) / maxf(0.001, delta)
		global_position = global_position.lerp(target_pos, minf(1.0, delta * 18.0))
		# CRITICAL FIX: puppet.glb faces +Z while player.gd walks toward -Z -> apply +PI offset!
		var target_yaw := lerp_angle(float(a["rot_y"]), float(b["rot_y"]), alpha) + PI
		rotation.y = lerp_angle(rotation.y, target_yaw, minf(1.0, delta * 16.0))

	_idle_t += delta
	_update_ragdoll(delta)
	_update_locomotion(delta, speed)
	_update_face_animations(delta)

	if _propeller_blades != null:
		_propeller_blades.rotation.y += delta * (9.5 if speed > 0.2 else 4.2)


func _update_ragdoll(delta: float) -> void:
	if _puppet_root == null:
		return
	if _ragdoll_timer > 0.0:
		_ragdoll_timer = maxf(0.0, _ragdoll_timer - delta)
		_ragdoll_vel.y -= 14.0 * delta
		_ragdoll_offset += _ragdoll_vel * delta
		if _ragdoll_offset.y < 0.0:
			_ragdoll_offset.y = 0.0
			_ragdoll_vel.y = absf(_ragdoll_vel.y) * 0.32
			_ragdoll_vel.x *= 0.65
			_ragdoll_vel.z *= 0.65
		var stand_blend := clampf(_ragdoll_timer / 0.35, 0.0, 1.0)
		_puppet_root.position = _ragdoll_offset * stand_blend
		_puppet_root.rotation.x = lerpf(0.0, PI * 0.48, stand_blend)
		if _hand_l != null:
			_hand_l.position = _hand_l.position.lerp(Vector3(-0.58, 1.05, 0.16), delta * 14.0)
		if _hand_r != null:
			_hand_r.position = _hand_r.position.lerp(Vector3( 0.58, 1.05, 0.16), delta * 14.0)
	else:
		_puppet_root.position = _puppet_root.position.lerp(Vector3.ZERO, minf(1.0, delta * 10.0))
		_puppet_root.rotation.x = lerpf(_puppet_root.rotation.x, 0.0, minf(1.0, delta * 10.0))


func _update_locomotion(delta: float, speed: float) -> void:
	if _ragdoll_timer > 0.0:
		return

	var celebrate := (_expression == "celebrate")
	if speed > 0.20 or celebrate:
		var hop_rate := 11.5 if celebrate else clampf(speed * 2.4, 5.0, 14.0)
		_hop_t += delta * hop_rate
		var s := sin(_hop_t)
		var c := cos(_hop_t)
		var bounce := absf(s)

		if has_body:
			if _torso != null:
				_torso.position.y = bounce * (0.14 if celebrate else 0.085)
				_torso.rotation.z = s * 0.11
				_torso.rotation.x = clampf(speed * 0.025, 0.0, 0.14)
				_torso.scale = Vector3.ONE
			if _head != null:
				_head.position.y = HEAD_STAND_Y + absf(sin(_hop_t - 0.35)) * (0.15 if celebrate else 0.095)
				_head.rotation.z = sin(_hop_t - 0.25) * 0.08
				_head.rotation.x = lerpf(_head.rotation.x, 0.0, minf(1.0, delta * 10.0))
				_head.rotation.y = lerpf(_head.rotation.y, 0.0, minf(1.0, delta * 10.0))
			if _hand_l != null:
				var target_l := Vector3(-0.48, 1.38 + bounce * 0.10, 0.22) if celebrate else Vector3(HAND_STAND_POS_L.x, HAND_STAND_POS_L.y + s * 0.07, HAND_STAND_POS_L.z + c * 0.08)
				_hand_l.position = _hand_l.position.lerp(target_l, minf(1.0, delta * 14.0))
			if _hand_r != null:
				var target_r := Vector3( 0.48, 1.38 + bounce * 0.10, 0.22) if celebrate else Vector3(HAND_STAND_POS_R.x, HAND_STAND_POS_R.y - s * 0.07, HAND_STAND_POS_R.z - c * 0.08)
				_hand_r.position = _hand_r.position.lerp(target_r, minf(1.0, delta * 14.0))
		else:
			# Rolling Head mode (Body Shredder body=false): tumbles adorably while keeping face readable!
			if _head != null:
				_head.position.y = HEAD_ROLL_Y + absf(sin(_hop_t * 1.2)) * 0.055
				_head.rotation.z = sin(_hop_t * 1.2) * 0.28
				_head.rotation.x = 0.16 + sin(_hop_t * 2.4) * 0.12
			if _hand_l != null:
				var roll_l := Vector3(HAND_ROLL_POS_L.x, HAND_ROLL_POS_L.y + s * 0.055, HAND_ROLL_POS_L.z + c * 0.06)
				_hand_l.position = _hand_l.position.lerp(roll_l, minf(1.0, delta * 14.0))
			if _hand_r != null:
				var roll_r := Vector3(HAND_ROLL_POS_R.x, HAND_ROLL_POS_R.y - s * 0.055, HAND_ROLL_POS_R.z - c * 0.06)
				_hand_r.position = _hand_r.position.lerp(roll_r, minf(1.0, delta * 14.0))
	else:
		# Idle breathing + figure-8 floating hand hover + subtle look-around
		var breath := sin(_idle_t * 2.2)
		var hover_x := cos(_idle_t * 1.7) * 0.018
		var hover_y := sin(_idle_t * 2.4) * 0.026

		if has_body:
			if _torso != null:
				_torso.position.y = lerpf(_torso.position.y, 0.0, minf(1.0, delta * 10.0))
				_torso.rotation.z = lerpf(_torso.rotation.z, 0.0, minf(1.0, delta * 10.0))
				_torso.rotation.x = lerpf(_torso.rotation.x, 0.0, minf(1.0, delta * 10.0))
				_torso.scale.y = 1.0 + breath * 0.015
			if _head != null:
				_head.position.y = lerpf(_head.position.y, HEAD_STAND_Y + breath * 0.012, minf(1.0, delta * 8.0))
				_head.rotation.z = lerpf(_head.rotation.z, 0.0, minf(1.0, delta * 8.0))
				_head.rotation.x = lerpf(_head.rotation.x, 0.0, minf(1.0, delta * 8.0))
				_head.rotation.y = sin(_idle_t * 0.7) * 0.08
			if _hand_l != null:
				_hand_l.position = _hand_l.position.lerp(HAND_STAND_POS_L + Vector3(hover_x, hover_y, 0.0), minf(1.0, delta * 8.0))
			if _hand_r != null:
				_hand_r.position = _hand_r.position.lerp(HAND_STAND_POS_R + Vector3(-hover_x, -hover_y, 0.0), minf(1.0, delta * 8.0))
		else:
			if _head != null:
				_head.position.y = lerpf(_head.position.y, HEAD_ROLL_Y, minf(1.0, delta * 8.0))
				_head.rotation.z = lerpf(_head.rotation.z, sin(_idle_t * 1.1) * 0.05, minf(1.0, delta * 8.0))
				_head.rotation.x = lerpf(_head.rotation.x, 0.0, minf(1.0, delta * 8.0))
				_head.rotation.y = sin(_idle_t * 0.7) * 0.10
			if _hand_l != null:
				_hand_l.position = _hand_l.position.lerp(HAND_ROLL_POS_L + Vector3(hover_x, hover_y * 0.8, 0.0), minf(1.0, delta * 8.0))
			if _hand_r != null:
				_hand_r.position = _hand_r.position.lerp(HAND_ROLL_POS_R + Vector3(-hover_x, -hover_y * 0.8, 0.0), minf(1.0, delta * 8.0))


func _update_face_animations(delta: float) -> void:
	# 1. Natural Periodic Blink (every 2.4-5.0s, 0.11s squash)
	_blink_timer -= delta
	if _blink_timer <= 0.0 and _blink_phase <= 0.0:
		_blink_phase = 0.11
		_blink_timer = 2.4 + fmod(absf(sin(_idle_t * 3.7)) * 2.6, 2.6)
	var eye_sy := 1.0
	if _blink_phase > 0.0:
		_blink_phase = maxf(0.0, _blink_phase - delta)
		var u := sin((_blink_phase / 0.11) * PI)
		eye_sy = lerpf(1.0, 0.08, u)
	if _eye_l != null:
		_eye_l.scale.y = eye_sy
	if _eye_r != null:
		_eye_r.scale.y = eye_sy

	# 2. Subtle Googly Pupil Darting
	_gaze_timer -= delta
	if _gaze_timer <= 0.0:
		_gaze_timer = 1.6 + fmod(absf(cos(_idle_t * 2.9)) * 1.9, 1.9)
		_gaze_target = Vector2(
			sin(_idle_t * 7.3) * 0.011,
			cos(_idle_t * 5.1) * 0.010
		)
	_gaze_current = _gaze_current.lerp(_gaze_target, minf(1.0, delta * 12.0))
	if _pupil_l != null and has_eye:
		_pupil_l.position = _pupil_l_base + Vector3(_gaze_current.x, _gaze_current.y, 0.0)
	if _pupil_r != null:
		_pupil_r.position = _pupil_r_base + Vector3(_gaze_current.x, _gaze_current.y, 0.0)

	# 3. Expressive Chunky Pillow Eyebrows
	var brow_tilt := 0.0
	var brow_dy := 0.0
	match _expression:
		"worried", "panic":
			brow_tilt = -0.22
			brow_dy = 0.012
		"angry":
			brow_tilt = 0.34
			brow_dy = -0.025
		"celebrate":
			brow_tilt = -0.14
			brow_dy = 0.028
		_:
			brow_tilt = 0.0
			brow_dy = 0.0

	if _brow_l != null:
		_brow_l.position.y = lerpf(_brow_l.position.y, _brow_l_base_pos.y + brow_dy, minf(1.0, delta * 10.0))
		_brow_l.rotation.z = lerpf(_brow_l.rotation.z, _brow_l_base_rot.z + brow_tilt, minf(1.0, delta * 10.0))
	if _brow_r != null:
		_brow_r.position.y = lerpf(_brow_r.position.y, _brow_r_base_pos.y + brow_dy, minf(1.0, delta * 10.0))
		_brow_r.rotation.z = lerpf(_brow_r.rotation.z, _brow_r_base_rot.z - brow_tilt, minf(1.0, delta * 10.0))

	# 4. Coral-Pink Pill Mouth Talking Flap
	var target_talk := 0.85 if _expression == "celebrate" else _talk_level
	_talk_smoothed = lerpf(_talk_smoothed, target_talk, minf(1.0, delta * 18.0))
	if has_mouth and _mouth_lip != null:
		var flap := _talk_smoothed * (0.65 + 0.35 * absf(sin(_idle_t * 22.0))) if _talk_smoothed > 0.05 else 0.0
		_mouth_lip.scale = Vector3(1.0 - flap * 0.12, 1.0 + flap * 0.95, 1.0)
		if _mouth_inner != null:
			var is_open := flap > 0.08
			_mouth_inner.visible = is_open
			if is_open:
				_mouth_inner.scale = Vector3(1.0, 0.65 + flap * 1.05, 1.0)
				_mouth_inner.position.z = 0.016
