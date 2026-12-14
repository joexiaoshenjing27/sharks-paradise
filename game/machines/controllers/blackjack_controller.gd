class_name BlackjackController
extends Node

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 1

var _dealer_anchor: Node3D
var _player_anchor: Node3D
var _dealer_score_lbl: Label3D
var _player_score_lbl: Label3D
var _action_nodes: Dictionary = {}
var _action_labels: Dictionary = {}
var _spawned_cards: Array[Node3D] = []
var _in_player_turn: bool = false

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num

	_dealer_anchor = _model.find_child("DealerCardAnchor", true, false) as Node3D
	_player_anchor = _model.find_child("PlayerCardAnchor", true, false) as Node3D

	for spec in [
		["Action_hit", "hit", "btn.hit"],
		["Action_stand", "stand", "btn.stand"],
		["Action_double", "double", "btn.double"],
	]:
		var btn := _model.find_child(str(spec[0]), true, false) as Node3D
		if btn != null:
			var act: String = str(spec[1])
			var lkey: String = str(spec[2])
			_action_nodes[act] = btn
			var proxy := InteractProxy.attach(btn, Vector3(0.36, 0.10, 0.18), lkey, func(_p): _send_action(act))
			proxy.set("proxy_kind", "action")
			proxy.set_meta("proxy_kind", "action")
			var lbl := Label3D.new()
			lbl.font = UiFonts.main_font()
			lbl.font_size = 26
			lbl.pixel_size = 0.0014
			lbl.text = tr(lkey)
			lbl.modulate = Color("#FFFDF7")
			lbl.outline_size = 0
			lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			lbl.visibility_range_end = 6.5
			lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
			lbl.position = Vector3(0.0, 0.036, 0.0)
			btn.add_child(lbl)
			_action_labels[act] = {"lbl": lbl, "key": lkey}

	var ds := _model.find_child("DealerScoreAnchor", true, false) as Node3D
	var ps := _model.find_child("PlayerScoreAnchor", true, false) as Node3D
	if ds != null:
		_dealer_score_lbl = _make_score_lbl(ds)
	if ps != null:
		_player_score_lbl = _make_score_lbl(ps)
	_set_actions_active(false, false)

func _make_score_lbl(parent: Node3D) -> Label3D:
	var l := Label3D.new()
	l.font = UiFonts.main_font()
	l.font_size = 34
	l.pixel_size = 0.0020
	l.modulate = Color("#FACC15")
	l.outline_size = 0
	l.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	l.visibility_range_end = 12.0
	l.rotation_degrees = Vector3(-70.0, 0.0, 0.0)
	parent.add_child(l)
	return l

func _send_action(act: String) -> void:
	if not _in_player_turn:
		return
	Audio.play_sfx("btn_press")
	if _machine != null and _machine.has_method("request_action"):
		_machine.call("request_action", {"action": act})
	else:
		Net.request_round_action(_machine_id, act)

func _set_actions_active(active: bool, can_double: bool) -> void:
	_in_player_turn = active
	for act in _action_nodes.keys():
		var n: Node3D = _action_nodes[act]
		if n != null:
			var enabled: bool = active and (str(act) != "double" or can_double)
			n.scale = Vector3.ONE if enabled else Vector3(0.92, 0.55, 0.92)

func _clear_cards() -> void:
	for c in _spawned_cards:
		if is_instance_valid(c):
			c.queue_free()
	_spawned_cards.clear()

func _spawn_hand(anchor: Node3D, cards: Array, hide_second: bool) -> void:
	if anchor == null:
		return
	var count := cards.size()
	for i in range(count):
		var c: Dictionary = cards[i]
		var hidden := hide_second and i == 1
		var card_root := Node3D.new()
		var offset_x := (float(i) - float(count - 1) * 0.5) * 0.145
		card_root.position = Vector3(offset_x, 0.008 + float(i) * 0.002, 0.0)
		var mi := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(0.115, 0.006, 0.165)
		mi.mesh = bm
		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color("#B91C1C") if hidden else Color("#FFFDF7")
		mat.roughness = 0.55
		mi.material_override = mat
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.visibility_range_end = 12.0
		card_root.add_child(mi)

		var lbl := Label3D.new()
		lbl.font = UiFonts.main_font()
		lbl.font_size = 36
		lbl.pixel_size = 0.0016
		lbl.outline_size = 0
		lbl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		lbl.visibility_range_end = 6.5
		lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		lbl.position = Vector3(0.0, 0.005, 0.0)
		if hidden:
			lbl.text = "?"
			lbl.modulate = Color("#FACC15")
		else:
			var suit := str(c.get("suit", ""))
			lbl.text = "%s\n%s" % [str(c.get("rank", "")), suit]
			lbl.modulate = Color("#DC2626") if (suit == "♥" or suit == "♦") else Color("#0F172A")
		card_root.add_child(lbl)
		anchor.add_child(card_root)
		_spawned_cards.append(card_root)

func _render_state(d: Dictionary) -> void:
	_clear_cards()
	var d_cards: Array = d.get("dealer_cards", [])
	var p_cards: Array = d.get("player_cards", [])
	var hide_hole := bool(d.get("hide_hole", false))
	_spawn_hand(_dealer_anchor, d_cards, hide_hole)
	_spawn_hand(_player_anchor, p_cards, false)
	if _dealer_score_lbl != null:
		if hide_hole and not d_cards.is_empty():
			_dealer_score_lbl.text = "%s: %d+?" % [tr("bj.dealer"), BlackjackLogic.card_point_value(str(d_cards[0].get("rank", "0")))]
		elif not d_cards.is_empty():
			var de := BlackjackLogic.evaluate_hand(d_cards)
			_dealer_score_lbl.text = "%s: %d" % [tr("bj.dealer"), int(de["total"])]
		else:
			_dealer_score_lbl.text = ""
	if _player_score_lbl != null:
		if not p_cards.is_empty():
			var pe := BlackjackLogic.evaluate_hand(p_cards)
			var tag := " (%s)" % tr("bj.bust") if bool(pe["is_bust"]) else (" (%s)" % tr("bj.blackjack") if bool(pe["is_blackjack"]) else "")
			_player_score_lbl.text = "%s: %d%s" % [tr("bj.player"), int(pe["total"]), tag]
		else:
			_player_score_lbl.text = ""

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
	_render_state(round_data)
	var hide_hole := bool(round_data.get("hide_hole", true))
	_set_actions_active(hide_hole, bool(round_data.get("can_double", true)))

func on_round_step(step_data: Dictionary) -> void:
	_render_state(step_data)
	var hide_hole := bool(step_data.get("hide_hole", false))
	_set_actions_active(hide_hole, bool(step_data.get("can_double", false)))

func on_round_end(end_data: Dictionary) -> void:
	_render_state(end_data)
	_set_actions_active(false, false)

func tick(_delta: float, _is_active: bool, _dist_to_player: float) -> void:
	pass

func refresh_language() -> void:
	for act in _action_labels.keys():
		var entry: Dictionary = _action_labels[act]
		var lbl: Label3D = entry["lbl"]
		if is_instance_valid(lbl):
			lbl.text = tr(str(entry["key"]))
