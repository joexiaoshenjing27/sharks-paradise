class_name BetButton
extends Node3D

var action_key: String = "btn.spin"
var on_pressed: Callable

var _btn_mesh: MeshInstance3D
var _lbl: Label3D
var _disabled: bool = false
var _saved_bet: int = 50

func _ready() -> void:
	var sc: PackedScene = load("res://assets/models/bet_button.glb")
	if sc == null:
		return
	var model := sc.instantiate()
	add_child(model)
	ColliderUtil.add_cylinder_collider(self, 0.12, 0.80, Vector3(0.0, 0.40, 0.0), ColliderUtil.PROP_LAYER, "BetBtnPedestalCol")
	_apply_cull(model)
	_btn_mesh = model.find_child("Btn_Main", true, false) as MeshInstance3D
	if _btn_mesh != null:
		# In glTF Y-up space, Btn_Main top face is +Y (AABB max.y = +0.022), up along face is -Z.
		_lbl = Label3D.new()
		_lbl.font = UiFonts.main_font()
		_lbl.font_size = 34
		_lbl.pixel_size = 0.0013
		_lbl.modulate = Color("#FFFFFF")
		_lbl.outline_size = 4
		_lbl.outline_modulate = Color("#0F0C18")
		_lbl.double_sided = true
		_lbl.render_priority = 1
		_lbl.visibility_range_end = 12.0
		_lbl.position = Vector3(0.0, 0.030, 0.0)
		_lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		_btn_mesh.add_child(_lbl)
		var bb_proxy := InteractProxy.attach(_btn_mesh, Vector3(0.26, 0.08, 0.16), action_key, func(_p): _press())
		bb_proxy.set_front_facing(Vector3(0.0, 1.0, 0.0), 0.1)
	I18n.locale_changed.connect(func(_l): _refresh())
	_refresh()

func _apply_cull(node: Node) -> void:
	if node is GeometryInstance3D:
		var gi := node as GeometryInstance3D
		gi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		gi.visibility_range_end = 16.0
	for c in node.get_children():
		_apply_cull(c)

func set_bet_display(amount: int) -> void:
	_saved_bet = amount
	_refresh()

func set_disabled(dis: bool) -> void:
	_disabled = dis
	if _btn_mesh != null and _btn_mesh.mesh != null and _btn_mesh.mesh.get_surface_count() > 0:
		var m := _btn_mesh.mesh.surface_get_material(0)
		if m is StandardMaterial3D:
			var dup := m.duplicate() as StandardMaterial3D
			dup.albedo_color = Color("#4A5568") if dis else Color("#2ECC71")
			dup.emission_enabled = not dis
			_btn_mesh.set_surface_override_material(0, dup)

func _press() -> void:
	if _disabled:
		return
	Audio.play_sfx("btn_press")
	if _btn_mesh != null:
		var base_y := _btn_mesh.position.y
		var tw := create_tween()
		tw.tween_property(_btn_mesh, "position:y", base_y - 0.012, 0.05)
		tw.tween_property(_btn_mesh, "position:y", base_y, 0.08)
	if on_pressed.is_valid():
		on_pressed.call()

func _refresh() -> void:
	if _lbl != null:
		_lbl.text = "%s\n%s" % [tr(action_key), MoneyFmt.format_full(_saved_bet)]
