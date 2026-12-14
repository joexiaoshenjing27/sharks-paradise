class_name PuppetAvatar
extends Node3D

const HAT_PATHS := {
	"top_hat": "res://assets/models/hat_top_hat.glb",
	"cap": "res://assets/models/hat_cap.glb",
	"beanie": "res://assets/models/hat_beanie.glb",
}

var peer_id: int = 0
var player_name: String = ""
var body_color: Color = Color("#EFA3B4")
var hat_id: String = "none"

var _model: Node3D
var _head: Node3D
var _leg_l: Node3D
var _leg_r: Node3D
var _hand_l: Node3D
var _hand_r: Node3D
var _hat_anchor: Node3D
var _hat_node: Node3D
var _name_lbl: Label3D

var _walk_t: float = 0.0
var _pose_buffer: Array[Dictionary] = [] # {t, pos, rot_y}
var _remote_mode: bool = false

func _ready() -> void:
	var scene: PackedScene = load("res://assets/models/puppet.glb")
	if scene != null:
		_model = scene.instantiate()
		add_child(_model)
		_head = _model.find_child("Head", true, false)
		_leg_l = _model.find_child("Leg_L", true, false)
		_leg_r = _model.find_child("Leg_R", true, false)
		_hand_l = _model.find_child("Hand_L", true, false)
		_hand_r = _model.find_child("Hand_R", true, false)
		_hat_anchor = _model.find_child("HatAnchor", true, false)
	_name_lbl = Label3D.new()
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
	apply_appearance(body_color, hat_id)

func set_display_name(n: String) -> void:
	player_name = n
	if _name_lbl != null:
		_name_lbl.text = n
		_name_lbl.visible = not n.is_empty()

func apply_appearance(col: Color, hat: String) -> void:
	body_color = col
	hat_id = hat
	if _model != null:
		_recolor(_model, col)
		_apply_perf(_model)
	if _hat_node != null:
		_hat_node.queue_free()
		_hat_node = null
	if _hat_anchor != null and HAT_PATHS.has(hat):
		var hs: PackedScene = load(HAT_PATHS[hat])
		if hs != null:
			_hat_node = hs.instantiate()
			_hat_anchor.add_child(_hat_node)

func _recolor(node: Node, col: Color) -> void:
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
	var speed := 0.0
	if _remote_mode and _pose_buffer.size() >= 2:
		var render_t := Time.get_ticks_msec() - int(Config.NET["pose_buffer_ms"])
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
		rotation.y = lerp_angle(rotation.y, lerp_angle(float(a["rot_y"]), float(b["rot_y"]), alpha), minf(1.0, delta * 16.0))

	if speed > 0.25:
		_walk_t += delta * minf(14.0, speed * 2.2)
		var s := sin(_walk_t)
		if _leg_l != null: _leg_l.rotation.x = s * 0.55
		if _leg_r != null: _leg_r.rotation.x = -s * 0.55
		if _hand_l != null: _hand_l.position.y = 0.78 + absf(s) * 0.06
		if _hand_r != null: _hand_r.position.y = 0.78 + absf(-s) * 0.06
	else:
		_walk_t += delta * 2.0
		var idle := sin(_walk_t) * 0.025
		if _leg_l != null: _leg_l.rotation.x = lerpf(_leg_l.rotation.x, 0.0, delta * 8.0)
		if _leg_r != null: _leg_r.rotation.x = lerpf(_leg_r.rotation.x, 0.0, delta * 8.0)
		if _hand_l != null: _hand_l.position.y = 0.78 + idle
		if _hand_r != null: _hand_r.position.y = 0.78 - idle
