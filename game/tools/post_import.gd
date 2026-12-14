@tool
extends EditorScenePostImport

func _post_import(scene: Node) -> Object:
	_process_node(scene)
	return scene

func _process_node(node: Node) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh != null:
			for i in range(mi.mesh.get_surface_count()):
				var m := mi.mesh.surface_get_material(i)
				if m is StandardMaterial3D:
					var sm := m as StandardMaterial3D
					sm.metallic_specular = 0.30
					if sm.resource_name.ends_with("_Emit") or sm.emission_enabled:
						sm.emission_enabled = true
	for child in node.get_children():
		_process_node(child)
