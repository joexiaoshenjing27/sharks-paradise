class_name ColliderUtil
extends RefCounted

## Utility for adding solid StaticBody3D colliders to any 3D prop/model.
## Layer 1 (bit 1): world walls/floors (blocks Player AND InteractRay).
## Layer 4 (bit 8): solid props/cabinets/puppets (blocks Player & physics, NEVER occludes surface InteractProxies).
const WORLD_LAYER := 1
const PROP_LAYER := 8

static func add_box_collider(
	parent: Node3D,
	size: Vector3,
	offset: Vector3 = Vector3.ZERO,
	layer: int = PROP_LAYER,
	body_name: String = "SolidCollider"
) -> StaticBody3D:
	var sb := StaticBody3D.new()
	sb.name = body_name
	sb.collision_layer = layer
	sb.collision_mask = 0
	var cs := CollisionShape3D.new()
	var bx := BoxShape3D.new()
	bx.size = size
	cs.shape = bx
	cs.position = offset
	sb.add_child(cs)
	parent.add_child(sb)
	return sb

static func add_cylinder_collider(
	parent: Node3D,
	radius: float,
	height: float,
	offset: Vector3 = Vector3.ZERO,
	layer: int = PROP_LAYER,
	body_name: String = "SolidCollider"
) -> StaticBody3D:
	var sb := StaticBody3D.new()
	sb.name = body_name
	sb.collision_layer = layer
	sb.collision_mask = 0
	var cs := CollisionShape3D.new()
	var cy := CylinderShape3D.new()
	cy.radius = radius
	cy.height = height
	cs.shape = cy
	cs.position = offset
	sb.add_child(cs)
	parent.add_child(sb)
	return sb

static func add_mesh_aabb_collider(
	root: Node3D,
	inset_xz: float = 0.04,
	layer: int = PROP_LAYER,
	body_name: String = "SolidCollider"
) -> StaticBody3D:
	if root == null:
		return null
	var merged := AABB()
	var has_aabb := false
	var stack: Array = [[root, Transform3D.IDENTITY]]
	while not stack.is_empty():
		var item: Array = stack.pop_back()
		var n: Node = item[0]
		var xf: Transform3D = item[1]
		for c in n.get_children():
			if c is Node3D:
				var cxf: Transform3D = xf * (c as Node3D).transform
				if c is MeshInstance3D:
					var mi := c as MeshInstance3D
					if mi.mesh != null:
						var ab := cxf * mi.mesh.get_aabb()
						if not has_aabb:
							merged = ab
							has_aabb = true
						else:
							merged = merged.merge(ab)
				stack.append([c, cxf])
	if not has_aabb:
		return null
	var sz := Vector3(
		maxf(0.20, merged.size.x - inset_xz * 2.0),
		maxf(0.25, merged.size.y),
		maxf(0.20, merged.size.z - inset_xz * 2.0)
	)
	var center := merged.position + merged.size * 0.5
	return add_box_collider(root, sz, center, layer, body_name)
