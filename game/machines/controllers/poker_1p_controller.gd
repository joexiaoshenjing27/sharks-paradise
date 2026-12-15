class_name Poker1PController
extends Node

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 3

var _is_active: bool = false
var _cards: Array = []
var _held: Array = [false, false, false, false, false]
var _last_hand_key: String = ""
var _last_mult: float = 0.0
var _anim_t: float = 0.0

var _card_nodes: Array[MeshInstance3D] = []
var _card_base_y: Array[float] = []
var _card_labels: Array[Label3D] = []
var _hold_nodes: Array[MeshInstance3D] = []
var _hold_labels: Array[Label3D] = []
var _lamp_nodes: Array[MeshInstance3D] = []
var _draw_node: MeshInstance3D
var _draw_lbl: Label3D
var _paytable_lbl: Label3D

var _mat_card_face: StandardMaterial3D
var _mat_card_back: StandardMaterial3D
var _mat_hold_on: StandardMaterial3D
var _mat_hold_off: StandardMaterial3D
var _mat_lamp_on: StandardMaterial3D
var _mat_lamp_off: StandardMaterial3D
var _mat_draw_on: StandardMaterial3D
var _mat_draw_off: StandardMaterial3D

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num
	_init_materials()
	if _model == null:
		return
	_wire_controls()
	_build_paytable()
	_reset_cards_visual()
	refresh_language()

func _init_materials() -> void:
	_mat_card_face = _make_mat(Color("#F8FAFC"), Color.BLACK, 0.0, 0.55)
	_mat_card_back = _make_mat(Color("#1D4ED8"), Color.BLACK, 0.0, 0.65)
	_mat_hold_on = _make_mat(Color("#F59E0B"), Color("#FACC15"), 1.0, 0.40)
	_mat_hold_off = _make_mat(Color("#78350F"), Color.BLACK, 0.0, 0.72)
	_mat_lamp_on = _make_mat(Color("#FACC15"), Color("#FDE047"), 1.5, 0.30)
	_mat_lamp_off = _make_mat(Color("#451A03"), Color.BLACK, 0.0, 0.75)
	_mat_draw_on = _make_mat(Color("#22C55E"), Color("#3EE06B"), 1.15, 0.42)
	_mat_draw_off = _make_mat(Color("#1F3A28"), Color.BLACK, 0.0, 0.80)

func _make_mat(albedo: Color, emit: Color, emit_energy: float, rough: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = albedo
	m.roughness = rough
	if emit_energy > 0.0:
		m.emission_enabled = true
		m.emission = emit
		m.emission_energy_multiplier = emit_energy
	return m

func _wire_controls() -> void:
	_card_nodes.clear()
	_card_base_y.clear()
	_card_labels.clear()
	_hold_nodes.clear()
	_hold_labels.clear()
	_lamp_nodes.clear()

	for i in range(5):
		var idx := i
		var cnode := _model.find_child("Card_%d" % i, true, false) as MeshInstance3D
		if cnode != null:
			cnode.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			cnode.visibility_range_end = 12.0
			_card_nodes.append(cnode)
			_card_base_y.append(cnode.position.y)
			InteractProxy.attach(
				cnode,
				Vector3(0.22, 0.06, 0.30),
				"poker.toggle_hold",
				func(_p): _toggle_hold(idx)
			)
			var clbl := _make_label(52, 0.0024, 6.5)
			clbl.position = Vector3(0.0, 0.012, 0.0)
			clbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
			cnode.add_child(clbl)
			_card_labels.append(clbl)
		else:
			_card_nodes.append(null)
			_card_base_y.append(1.01)
			_card_labels.append(null)

		var hnode := _model.find_child("Action_hold_%d" % i, true, false) as MeshInstance3D
		if hnode != null:
			hnode.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			hnode.visibility_range_end = 12.0
			_hold_nodes.append(hnode)
			InteractProxy.attach(
				hnode,
				Vector3(0.24, 0.08, 0.16),
				"poker.hold",
				func(_p): _toggle_hold(idx)
			)
			var hlbl := _make_label(30, 0.0022, 6.5)
			hlbl.position = Vector3(0.0, 0.036, 0.0)
			hlbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
			hnode.add_child(hlbl)
			_hold_labels.append(hlbl)
		else:
			_hold_nodes.append(null)
			_hold_labels.append(null)

		var lnode := _model.find_child("HoldLamp_%d" % i, true, false) as MeshInstance3D
		if lnode != null:
			lnode.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			lnode.visibility_range_end = 12.0
		_lamp_nodes.append(lnode)

	_draw_node = _model.find_child("Action_draw", true, false) as MeshInstance3D
	if _draw_node != null:
		_draw_node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_draw_node.visibility_range_end = 12.0
		InteractProxy.attach(
			_draw_node,
			Vector3(0.58, 0.09, 0.20),
			"poker.draw",
			func(_p): _request_action({"action": "draw", "held": _held.duplicate()})
		)
		_draw_lbl = _make_label(36, 0.0026, 6.5)
		_draw_lbl.position = Vector3(0.0, 0.044, 0.0)
		_draw_lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		_draw_node.add_child(_draw_lbl)

func _build_paytable() -> void:
	var anchor := _model.find_child("PaytableAnchor", true, false) as Node3D
	if anchor != null:
		_paytable_lbl = _make_label(24, 0.00185, 12.0)
		_paytable_lbl.modulate = Color("#FEF08A")
		_paytable_lbl.position = Vector3(0.0, -0.02, 0.03)
		anchor.add_child(_paytable_lbl)

func _make_label(font_size: int, pixel_size: float, vis_end: float) -> Label3D:
	var lbl := Label3D.new()
	lbl.font = UiFonts.main_font()
	lbl.font_size = font_size
	lbl.pixel_size = pixel_size
	lbl.outline_size = 0
	lbl.visibility_range_end = vis_end
	lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return lbl

func get_default_choice() -> Variant:
	return null

func needs_choice() -> bool:
	return false

func has_valid_choice(_choice: Variant) -> bool:
	return true

func get_bet_button_key() -> String:
	return "btn.deal"

func apply_choice_visual(_choice: Variant) -> void:
	pass

func on_round_start(round_data: Dictionary) -> void:
	_is_active = true
	_cards = (round_data.get("cards", []) as Array).duplicate(true)
	_held = (round_data.get("held", [false, false, false, false, false]) as Array).duplicate()
	_last_hand_key = str(round_data.get("preview_hand_key", ""))
	_last_mult = float(round_data.get("preview_mult", 0.0))
	_sync_card_faces()
	_sync_hold_visuals()
	_update_draw_visual(true)
	_refresh_paytable()

func on_round_step(step_data: Dictionary) -> void:
	if not bool(step_data.get("valid", true)):
		return
	var act := str(step_data.get("action", ""))
	if act == "toggle_hold" or act == "set_holds":
		if step_data.has("held"):
			_held = (step_data["held"] as Array).duplicate()
		_sync_hold_visuals()
	elif act == "draw":
		if step_data.has("cards"):
			_cards = (step_data["cards"] as Array).duplicate(true)
		_last_hand_key = str(step_data.get("hand_key", ""))
		_last_mult = float(step_data.get("mult", 0.0))
		_sync_card_faces()
		_refresh_paytable()

func on_round_end(end_data: Dictionary) -> void:
	_is_active = false
	if end_data.has("final_cards"):
		_cards = (end_data["final_cards"] as Array).duplicate(true)
		_sync_card_faces()
	_last_hand_key = str(end_data.get("hand_key", _last_hand_key))
	_last_mult = float(end_data.get("mult", _last_mult))
	_update_draw_visual(false)
	_refresh_paytable()

func tick(delta: float, is_active: bool, dist_to_player: float) -> void:
	if not is_active and not _is_active and dist_to_player > 18.0:
		return
	_anim_t += delta
	for i in range(mini(5, _card_nodes.size())):
		var cn := _card_nodes[i]
		if cn == null:
			continue
		var is_held: bool = i < _held.size() and bool(_held[i])
		var target_y: float = _card_base_y[i] + (0.042 if (_is_active and is_held) else 0.0)
		cn.position.y = lerpf(cn.position.y, target_y, minf(1.0, delta * 12.0))

func refresh_language() -> void:
	for i in range(_hold_labels.size()):
		var lbl := _hold_labels[i]
		if lbl != null:
			lbl.text = tr("poker.hold")
	if _draw_lbl != null:
		_draw_lbl.text = tr("poker.draw")
	_refresh_paytable()

func _reset_cards_visual() -> void:
	_cards.clear()
	_held = [false, false, false, false, false]
	for i in range(mini(5, _card_nodes.size())):
		if _card_nodes[i] != null:
			_card_nodes[i].material_override = _mat_card_back
		if _card_labels[i] != null:
			_card_labels[i].text = ""
	_sync_hold_visuals()
	_update_draw_visual(false)

func _sync_card_faces() -> void:
	for i in range(mini(5, _card_nodes.size())):
		var cn := _card_nodes[i]
		var cl := _card_labels[i]
		if i < _cards.size():
			var c: Dictionary = _cards[i]
			var rank := str(c.get("rank", ""))
			var suit := str(c.get("suit", ""))
			if cn != null:
				cn.material_override = _mat_card_face
			if cl != null:
				cl.text = "%s\n%s" % [rank, suit]
				cl.modulate = Color("#DC2626") if (suit == "♥" or suit == "♦") else Color("#0F172A")
		else:
			if cn != null:
				cn.material_override = _mat_card_back
			if cl != null:
				cl.text = ""

func _sync_hold_visuals() -> void:
	for i in range(5):
		var on: bool = _is_active and i < _held.size() and bool(_held[i])
		if i < _hold_nodes.size() and _hold_nodes[i] != null:
			_hold_nodes[i].material_override = _mat_hold_on if on else _mat_hold_off
		if i < _lamp_nodes.size() and _lamp_nodes[i] != null:
			_lamp_nodes[i].material_override = _mat_lamp_on if on else _mat_lamp_off

func _update_draw_visual(enabled: bool) -> void:
	if _draw_node != null:
		_draw_node.material_override = _mat_draw_on if enabled else _mat_draw_off

func _refresh_paytable() -> void:
	if _paytable_lbl == null:
		return
	var lines: Array[String] = [tr("poker.paytable_title")]
	for row in Poker1PLogic.PAYTABLE:
		var k := str(row["key"])
		var prefix := ">> " if (not _last_hand_key.is_empty() and k == _last_hand_key) else "   "
		lines.append("%s%s  %d×" % [prefix, tr(k), int(row["mult"])])
	_paytable_lbl.text = "\n".join(lines)

func _toggle_hold(idx: int) -> void:
	if not _is_active:
		return
	_request_action({"action": "toggle_hold", "index": idx})

func _request_action(act_dict: Dictionary) -> void:
	if not _is_active or _machine == null:
		return
	if _machine.has_method("request_action"):
		_machine.call("request_action", act_dict)
