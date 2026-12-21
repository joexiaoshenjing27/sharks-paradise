class_name InteractProxy
extends StaticBody3D

# Dedicated physics layer (Layer 3, bitmask 4) so InteractRay (mask 1|4 = 5)
# hits interactables while walls (layer 1) still occlude them, and the Player
# CharacterBody3D (mask 1) NEVER physically collides or snags on keypad keys/buttons.
const INTERACT_COLLISION_LAYER := 4

@export var enabled: bool = true
@export var single_sided: bool = false
@export var front_local_dir: Vector3 = Vector3(0.0, 0.0, 1.0)
@export var min_front_dot: float = 0.05

var label_key: String = ""
var label_literal: String = ""
var proxy_kind: String = "" # "" | "choice" | "action" | "drag_slider"
var on_interact: Callable
var on_drag: Callable
var _front_ref_node: Node3D = null

static func attach(target: Node3D, box_size: Vector3, p_label_key: String, p_cb: Callable, p_literal: String = "", p_offset: Vector3 = Vector3.ZERO) -> InteractProxy:
	var proxy := InteractProxy.new()
	proxy.label_key = p_label_key
	proxy.label_literal = p_literal
	proxy.on_interact = p_cb
	proxy.collision_layer = INTERACT_COLLISION_LAYER
	proxy.collision_mask = 0
	var cs := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = box_size
	cs.shape = shape
	cs.position = p_offset
	proxy.add_child(cs)
	target.add_child(proxy)
	return proxy

func set_enabled(en: bool) -> void:
	enabled = en

func set_front_facing(local_dir: Vector3 = Vector3(0.0, 0.0, 1.0), p_min_dot: float = 0.05, ref_node: Node3D = null) -> void:
	single_sided = true
	front_local_dir = local_dir.normalized() if local_dir.length_squared() > 0.0001 else Vector3(0.0, 0.0, 1.0)
	min_front_dot = p_min_dot
	_front_ref_node = ref_node

func is_accessible_from(viewer_world_pos: Vector3) -> bool:
	if not enabled or not is_visible_in_tree():
		return false
	if not single_sided:
		return true
	var origin_pos: Vector3 = global_position
	if get_child_count() > 0 and get_child(0) is Node3D:
		origin_pos = (get_child(0) as Node3D).global_position
	var to_viewer: Vector3 = viewer_world_pos - origin_pos
	if to_viewer.length_squared() < 0.0001:
		return true
	var basis_node: Node3D = _front_ref_node if (_front_ref_node != null and is_instance_valid(_front_ref_node)) else self
	var world_front: Vector3 = (basis_node.global_transform.basis * front_local_dir).normalized()
	return to_viewer.normalized().dot(world_front) >= min_front_dot

func get_interact_label() -> String:
	if not label_literal.is_empty():
		return label_literal
	if not label_key.is_empty():
		return tr(label_key)
	return ""

func is_draggable() -> bool:
	return enabled and (proxy_kind == "drag_slider" or str(get_meta("proxy_kind", "")) == "drag_slider")

func drag_to_world(world_hit: Vector3) -> void:
	if not enabled:
		return
	if on_drag.is_valid():
		on_drag.call(world_hit)
		return
	if has_meta("slider_controller"):
		var ctrl: Object = get_meta("slider_controller")
		if ctrl != null and ctrl.has_method("set_slider_from_world_x"):
			ctrl.call("set_slider_from_world_x", world_hit)

func interact(player: Node) -> void:
	if not enabled:
		return
	if on_interact.is_valid():
		on_interact.call(player)
