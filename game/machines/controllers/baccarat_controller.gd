class_name BaccaratController
extends Node

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 3

var _selected_spot: String = ""
var _is_active: bool = false
var _anim_t: float = 0.0
var _deal_order: Array = []
var _revealed_count: int = 0
var _shown_player: Array = []
var _shown_banker: Array = []
var _road_history: Array[String] = []

var _spot_nodes: Dictionary = {} # spot -> MeshInstance3D
var _spot_labels: Dictionary = {} # spot -> Label3D
var _p_cards: Array[MeshInstance3D] = []
var _p_labels: Array[Label3D] = []
var _b_cards: Array[MeshInstance3D] = []
var _b_labels: Array[Label3D] = []
var _player_plaque_lbl: Label3D
var _banker_plaque_lbl: Label3D
var _road_lbl: Label3D

var _mat_player_on: StandardMaterial3D
var _mat_player_off: StandardMaterial3D
var _mat_tie_on: StandardMaterial3D
var _mat_tie_off: StandardMaterial3D
var _mat_banker_on: StandardMaterial3D
var _mat_banker_off: StandardMaterial3D

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num
	_init_materials()
	if _model == null:
		return
	_wire_controls()
	_build_plaques()
	_hide_all_cards()
	refresh_language()

func _init_materials() -> void:
	_mat_player_on = _make_mat(Color("#2563EB"), Color("#60A5FA"), 1.0, 0.42)
	_mat_player_off = _make_mat(Color("#1E3A8A"), Color.BLACK, 0.0, 0.76)
	_mat_tie_on = _make_mat(Color("#16A34A"), Color("#4ADE80"), 1.0, 0.42)
	_mat_tie_off = _make_mat(Color("#14532D"), Color.BLACK, 0.0, 0.76)
	_mat_banker_on = _make_mat(Color("#DC2626"), Color("#F87171"), 1.0, 0.42)
	_mat_banker_off = _make_mat(Color("#7F1D1D"), Color.BLACK, 0.0, 0.76)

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
	for pair in [
		["Choice_player", "player", "baccarat.player"],
		["Choice_tie", "tie", "baccarat.tie"],
		["Choice_banker", "banker", "baccarat.banker"],
	]:
		var n := _model.find_child(pair[0], true, false) as MeshInstance3D
		if n == null:
			continue
		n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		n.visibility_range_end = 12.0
		var spot_id: String = pair[1]
		_spot_nodes[spot_id] = n
		InteractProxy.attach(n, Vector3(0.48, 0.07, 0.24), pair[2], func(_p): _request_choice(spot_id))

		var lbl := _make_label(34, 0.0024, 6.5)
		lbl.position = Vector3(0.0, 0.032, 0.0)
		lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		n.add_child(lbl)
		_spot_labels[spot_id] = lbl

	_p_cards.clear()
	_p_labels.clear()
	_b_cards.clear()
	_b_labels.clear()
	for i in range(3):
		var pc := _model.find_child("PlayerCard_%d" % i, true, false) as MeshInstance3D
		if pc != null:
			pc.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			pc.visibility_range_end = 12.0
			var pl := _make_label(46, 0.0022, 6.5)
			pl.position = Vector3(0.0, 0.011, 0.0)
			pl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
			pc.add_child(pl)
			_p_cards.append(pc)
			_p_labels.append(pl)
		else:
			_p_cards.append(null)
			_p_labels.append(null)

		var bc := _model.find_child("BankerCard_%d" % i, true, false) as MeshInstance3D
		if bc != null:
			bc.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			bc.visibility_range_end = 12.0
			var bl := _make_label(46, 0.0022, 6.5)
			bl.position = Vector3(0.0, 0.011, 0.0)
			bl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
			bc.add_child(bl)
			_b_cards.append(bc)
			_b_labels.append(bl)
		else:
			_b_cards.append(null)
			_b_labels.append(null)

func _build_plaques() -> void:
	var pa := _model.find_child("PlayerPlaqueAnchor", true, false) as Node3D
	if pa != null:
		_player_plaque_lbl = _make_label(38, 0.0026, 12.0)
		_player_plaque_lbl.modulate = Color("#60A5FA")
		_player_plaque_lbl.position = Vector3(0.0, 0.0, 0.025)
		pa.add_child(_player_plaque_lbl)

	var ba := _model.find_child("BankerPlaqueAnchor", true, false) as Node3D
	if ba != null:
		_banker_plaque_lbl = _make_label(38, 0.0026, 12.0)
		_banker_plaque_lbl.modulate = Color("#F87171")
		_banker_plaque_lbl.position = Vector3(0.0, 0.0, 0.025)
		ba.add_child(_banker_plaque_lbl)

	var ra := _model.find_child("BeadRoadAnchor", true, false) as Node3D
	if ra != null:
		_road_lbl = _make_label(30, 0.0026, 12.0)
		_road_lbl.modulate = Color("#FEF08A")
		_road_lbl.position = Vector3(0.0, 0.0, 0.03)
		ra.add_child(_road_lbl)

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
	return true

func has_valid_choice(choice: Variant) -> bool:
	return BaccaratLogic.is_valid_choice(choice)

func get_bet_button_key() -> String:
	return "btn.deal"

func apply_choice_visual(choice: Variant) -> void:
	_selected_spot = BaccaratLogic.normalize_spot(choice) if BaccaratLogic.is_valid_choice(choice) else ""
	var pnode := _spot_nodes.get("player", null) as MeshInstance3D
	if pnode != null:
		pnode.material_override = _mat_player_on if _selected_spot == "player" else _mat_player_off
	var tnode := _spot_nodes.get("tie", null) as MeshInstance3D
	if tnode != null:
		tnode.material_override = _mat_tie_on if _selected_spot == "tie" else _mat_tie_off
	var bnode := _spot_nodes.get("banker", null) as MeshInstance3D
	if bnode != null:
		bnode.material_override = _mat_banker_on if _selected_spot == "banker" else _mat_banker_off

func on_round_start(round_data: Dictionary) -> void:
	_is_active = true
	_anim_t = 0.0
	_revealed_count = 0
	_shown_player.clear()
	_shown_banker.clear()
	_deal_order = (round_data.get("deal_order", []) as Array).duplicate(true)
	_hide_all_cards()
	_refresh_plaques()

func on_round_step(_step_data: Dictionary) -> void:
	pass

func on_round_end(end_data: Dictionary) -> void:
	_is_active = false
	if end_data.has("player_cards"):
		_shown_player = (end_data["player_cards"] as Array).duplicate(true)
		_show_hand_cards(_p_cards, _p_labels, _shown_player)
	if end_data.has("banker_cards"):
		_shown_banker = (end_data["banker_cards"] as Array).duplicate(true)
		_show_hand_cards(_b_cards, _b_labels, _shown_banker)
	var winner := str(end_data.get("winner", ""))
	if winner in ["player", "banker", "tie"]:
		_road_history.append(winner)
		if _road_history.size() > 18:
			_road_history.pop_front()
	_refresh_plaques()
	_refresh_road()

func tick(delta: float, is_active: bool, dist_to_player: float) -> void:
	if not is_active and not _is_active and dist_to_player > 18.0:
		return
	if not _is_active or _deal_order.is_empty():
		return
	_anim_t += delta
	var target_count: int = mini(_deal_order.size(), int(floor(_anim_t / 0.32)) + 1)
	while _revealed_count < target_count:
		var item: Dictionary = _deal_order[_revealed_count]
		_revealed_count += 1
		var who := str(item.get("who", "player"))
		var card: Dictionary = item.get("card", {})
		if who == "player":
			_shown_player.append(card)
			_show_hand_cards(_p_cards, _p_labels, _shown_player)
		else:
			_shown_banker.append(card)
			_show_hand_cards(_b_cards, _b_labels, _shown_banker)
		_refresh_plaques()

func refresh_language() -> void:
	for pair in [
		["player", "baccarat.player"],
		["tie", "baccarat.tie"],
		["banker", "baccarat.banker"],
	]:
		var lbl := _spot_labels.get(pair[0], null) as Label3D
		if lbl != null:
			lbl.text = tr(pair[1])
	_refresh_plaques()
	_refresh_road()

func _hide_all_cards() -> void:
	for i in range(3):
		if i < _p_cards.size() and _p_cards[i] != null:
			_p_cards[i].visible = false
		if i < _b_cards.size() and _b_cards[i] != null:
			_b_cards[i].visible = false

func _show_hand_cards(meshes: Array[MeshInstance3D], labels: Array[Label3D], cards: Array) -> void:
	for i in range(mini(3, meshes.size())):
		if meshes[i] == null:
			continue
		if i < cards.size():
			meshes[i].visible = true
			var c: Dictionary = cards[i]
			var r := str(c.get("rank", ""))
			var s := str(c.get("suit", ""))
			if labels[i] != null:
				labels[i].text = "%s\n%s" % [r, s]
				labels[i].modulate = Color("#DC2626") if (s == "♥" or s == "♦") else Color("#0F172A")
		else:
			meshes[i].visible = false

func _refresh_plaques() -> void:
	var p_val := str(BaccaratLogic.hand_total(_shown_player)) if not _shown_player.is_empty() else "-"
	var b_val := str(BaccaratLogic.hand_total(_shown_banker)) if not _shown_banker.is_empty() else "-"
	if _player_plaque_lbl != null:
		_player_plaque_lbl.text = "%s\n%s" % [tr("baccarat.plaque.player"), p_val]
	if _banker_plaque_lbl != null:
		_banker_plaque_lbl.text = "%s\n%s" % [tr("baccarat.plaque.banker"), b_val]

func _refresh_road() -> void:
	if _road_lbl == null:
		return
	var marks: Array[String] = []
	for w in _road_history:
		if w == "player":
			marks.append(tr("baccarat.road.p"))
		elif w == "banker":
			marks.append(tr("baccarat.road.b"))
		else:
			marks.append(tr("baccarat.road.t"))
	var body := " ".join(marks) if not marks.is_empty() else "-"
	_road_lbl.text = "%s\n%s" % [tr("baccarat.road.title"), body]

func _request_choice(val: Variant) -> void:
	if _is_active or _machine == null:
		return
	if _machine.has_method("request_choice"):
		_machine.call("request_choice", val)
	elif _machine.has_method("_pick_choice"):
		_machine.call("_pick_choice", val)
