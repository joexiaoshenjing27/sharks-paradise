class_name InteractProxy
extends StaticBody3D

# Dedicated physics layer (Layer 3, bitmask 4) so InteractRay (mask 1|4 = 5)
# hits interactables while walls (layer 1) still occlude them, and the Player
# CharacterBody3D (mask 1) NEVER physically collides or snags on keypad keys/buttons.
const INTERACT_COLLISION_LAYER := 4

var label_key: String = ""
var label_literal: String = ""
var proxy_kind: String = "" # "" | "choice" | "action" | "drag_slider"
var on_interact: Callable
var on_drag: Callable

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

func get_interact_label() -> String:
	if not label_literal.is_empty():
		return label_literal
	if not label_key.is_empty():
		return tr(label_key)
	return ""

func is_draggable() -> bool:
	return proxy_kind == "drag_slider" or str(get_meta("proxy_kind", "")) == "drag_slider"

func drag_to_world(world_hit: Vector3) -> void:
	if on_drag.is_valid():
		on_drag.call(world_hit)
		return
	if has_meta("slider_controller"):
		var ctrl: Object = get_meta("slider_controller")
		if ctrl != null and ctrl.has_method("set_slider_from_world_x"):
			ctrl.call("set_slider_from_world_x", world_hit)

func interact(player: Node) -> void:
	if on_interact.is_valid():
		on_interact.call(player)
