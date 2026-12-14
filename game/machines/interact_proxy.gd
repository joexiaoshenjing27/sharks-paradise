class_name InteractProxy
extends StaticBody3D

var label_key: String = ""
var label_literal: String = ""
var on_interact: Callable

static func attach(target: Node3D, box_size: Vector3, p_label_key: String, p_cb: Callable, p_literal: String = "") -> InteractProxy:
	var proxy := InteractProxy.new()
	proxy.label_key = p_label_key
	proxy.label_literal = p_literal
	proxy.on_interact = p_cb
	proxy.collision_layer = 1
	proxy.collision_mask = 0
	var cs := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = box_size
	cs.shape = shape
	proxy.add_child(cs)
	target.add_child(proxy)
	return proxy

func get_interact_label() -> String:
	if not label_literal.is_empty():
		return label_literal
	if not label_key.is_empty():
		return tr(label_key)
	return ""

func interact(player: Node) -> void:
	if on_interact.is_valid():
		on_interact.call(player)
