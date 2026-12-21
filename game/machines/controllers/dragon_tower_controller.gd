class_name DragonTowerController
extends Node

var _machine: Node3D
var _model: Node3D
var _machine_id: String = ""
var _floor_num: int = 3

var _difficulty: String = "medium"
var _is_active: bool = false
var _current_row: int = 0
var _cleared_rows: int = 0
var _current_mult: float = 0.0
var _busted: bool = false
var _anim_t: float = 0.0

var _tiles: Dictionary = {} # "r_c" -> MeshInstance3D
var _tile_proxies: Dictionary = {} # "r_c" -> InteractProxy
var _tile_labels: Dictionary = {} # "r_c" -> Label3D
var _tile_base_z: Dictionary = {} # "r_c" -> float
var _tile_target_z: Dictionary = {} # "r_c" -> float
var _choice_nodes: Dictionary = {} # diff -> MeshInstance3D
var _choice_labels: Dictionary = {} # diff -> Label3D
var _cashout_node: MeshInstance3D
var _cashout_lbl: Label3D
var _ladder_lbl: Label3D
var _status_lbl: Label3D

var _mat_closed: StandardMaterial3D
var _mat_active: StandardMaterial3D
var _mat_egg: StandardMaterial3D
var _mat_bomb: StandardMaterial3D
var _mat_dim: StandardMaterial3D
var _mat_choice_on: StandardMaterial3D
var _mat_choice_off: StandardMaterial3D
var _mat_cash_on: StandardMaterial3D
var _mat_cash_off: StandardMaterial3D

func setup(machine: Node3D, model_root: Node3D, machine_id: String, floor_num: int) -> void:
	_machine = machine
	_model = model_root
	_machine_id = machine_id
	_floor_num = floor_num
	_init_materials()
	if _model == null:
		return
	_wire_controls()
	_build_displays()
	apply_choice_visual(_difficulty)
	_reset_board_visuals()
	refresh_language()

func _init_materials() -> void:
	_mat_closed = _make_mat(Color("#3F2B30"), Color.BLACK, 0.0, 0.78)
	_mat_active = _make_mat(Color("#B45309"), Color("#FACC15"), 0.85, 0.45)
	_mat_egg = _make_mat(Color("#FACC15"), Color("#FDE047"), 1.05, 0.35)
	_mat_bomb = _make_mat(Color("#DC2626"), Color("#FF3B30"), 1.15, 0.40)
	_mat_dim = _make_mat(Color("#26191D"), Color.BLACK, 0.0, 0.85)
	_mat_choice_on = _make_mat(Color("#F59E0B"), Color("#FACC15"), 0.95, 0.42)
	_mat_choice_off = _make_mat(Color("#47262A"), Color.BLACK, 0.0, 0.75)
	_mat_cash_on = _make_mat(Color("#22C55E"), Color("#3EE06B"), 1.15, 0.42)
	_mat_cash_off = _make_mat(Color("#1F3A28"), Color.BLACK, 0.0, 0.80)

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
	# 6x4 tower tiles
	for r in range(6):
		for c in range(4):
			var key := "%d_%d" % [r, c]
			var tnode := _model.find_child("Tile_%d_%d" % [r, c], true, false) as MeshInstance3D
			if tnode == null:
				continue
			tnode.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			tnode.visibility_range_end = 12.0
			_tiles[key] = tnode
			_tile_base_z[key] = tnode.position.z
			_tile_target_z[key] = tnode.position.z

			var row_cap := r
			var col_cap := c
			var tproxy := InteractProxy.attach(
				tnode,
				Vector3(0.28, 0.18, 0.12),
				"dt.tile_pick",
				func(_p): _on_tile_clicked(row_cap, col_cap)
			)
			_tile_proxies[key] = tproxy

			var lbl := _make_label(40, 0.0026, 6.5)
			lbl.position = Vector3(0.0, 0.0, 0.055)
			tnode.add_child(lbl)
			_tile_labels[key] = lbl

	# Difficulty selector buttons
	for pair in [
		["Choice_easy", "easy", "dt.diff.easy"],
		["Choice_medium", "medium", "dt.diff.medium"],
		["Choice_hard", "hard", "dt.diff.hard"],
	]:
		var n := _model.find_child(pair[0], true, false) as MeshInstance3D
		if n == null:
			continue
		n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		n.visibility_range_end = 12.0
		var diff_id: String = pair[1]
		_choice_nodes[diff_id] = n
		InteractProxy.attach(n, Vector3(0.34, 0.09, 0.20), pair[2], func(_p): _request_choice(diff_id))

		var clbl := _make_label(34, 0.0025, 6.5)
		clbl.position = Vector3(0.0, 0.042, 0.0)
		clbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		n.add_child(clbl)
		_choice_labels[diff_id] = clbl

	# Cash Out pad
	_cashout_node = _model.find_child("Action_cashout", true, false) as MeshInstance3D
	if _cashout_node != null:
		_cashout_node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_cashout_node.visibility_range_end = 12.0
		InteractProxy.attach(
			_cashout_node,
			Vector3(0.46, 0.10, 0.22),
			"dt.cash_out",
			func(_p): _request_action({"action": "cash_out"})
		)
		_cashout_lbl = _make_label(34, 0.0025, 6.5)
		_cashout_lbl.position = Vector3(0.0, 0.046, 0.0)
		_cashout_lbl.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
		_cashout_node.add_child(_cashout_lbl)

func _build_displays() -> void:
	var ladder_anchor := _model.find_child("LadderAnchor", true, false) as Node3D
	if ladder_anchor != null:
		_ladder_lbl = _make_label(34, 0.0028, 12.0)
		_ladder_lbl.modulate = Color("#FDE047")
		_ladder_lbl.position = Vector3(0.0, 0.0, 0.02)
		ladder_anchor.add_child(_ladder_lbl)

	var status_anchor := _model.find_child("StatusAnchor", true, false) as Node3D
	if status_anchor != null:
		_status_lbl = _make_label(32, 0.0025, 12.0)
		_status_lbl.modulate = Color("#F8FAFC")
		_status_lbl.position = Vector3(0.0, 0.06, 0.05)
		status_anchor.add_child(_status_lbl)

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
	return "medium"

func needs_choice() -> bool:
	return false

func has_valid_choice(choice: Variant) -> bool:
	var d := DragonTowerLogic.normalize_difficulty(choice)
	return d in DragonTowerLogic.VALID_DIFFICULTIES

func get_bet_button_key() -> String:
	return "btn.start"

func apply_choice_visual(choice: Variant) -> void:
	_difficulty = DragonTowerLogic.normalize_difficulty(choice)
	var cfg := DragonTowerLogic.get_difficulty_config(_difficulty)
	var active_cols: int = int(cfg["cols"])
	for diff_id in _choice_nodes.keys():
		var m := _choice_nodes[diff_id] as MeshInstance3D
		if m != null:
			m.material_override = _mat_choice_on if diff_id == _difficulty else _mat_choice_off
	for r in range(6):
		for c in range(4):
			var key := "%d_%d" % [r, c]
			var t := _tiles.get(key, null) as MeshInstance3D
			if t != null:
				t.visible = (c < active_cols)
			var tp := _tile_proxies.get(key, null) as InteractProxy
			if tp != null:
				tp.set_enabled(c < active_cols)
	_refresh_ladder()
	_refresh_status()

func on_round_start(round_data: Dictionary) -> void:
	_is_active = true
	_busted = false
	if round_data.has("difficulty"):
		_difficulty = DragonTowerLogic.normalize_difficulty(round_data["difficulty"])
		apply_choice_visual(_difficulty)
	_current_row = int(round_data.get("current_row", 0))
	_cleared_rows = int(round_data.get("cleared_rows", 0))
	_current_mult = float(round_data.get("current_mult", 0.0))
	_reset_board_visuals()
	_highlight_active_row()
	_update_cashout_visual(false)
	_refresh_ladder()
	_refresh_status()

func on_round_step(step_data: Dictionary) -> void:
	if not bool(step_data.get("valid", true)):
		return
	var act := str(step_data.get("action", ""))
	if act == "pick":
		var r: int = int(step_data.get("row", _current_row))
		var c: int = int(step_data.get("col", 0))
		var safe: bool = bool(step_data.get("safe", false))
		_cleared_rows = int(step_data.get("cleared_rows", _cleared_rows))
		_current_row = int(step_data.get("current_row", _current_row))
		_current_mult = float(step_data.get("current_mult", _current_mult))

		var row_reveal: Array = step_data.get("row_reveal", [])
		if not row_reveal.is_empty():
			_reveal_row(r, row_reveal, c)
		else:
			_set_tile_state(r, c, "egg" if safe else "bomb", true)

		if not safe:
			_busted = true
			if step_data.has("rows"):
				_reveal_all_rows(step_data["rows"])
			_update_cashout_visual(false)
		else:
			_highlight_active_row()
			_update_cashout_visual(bool(step_data.get("can_cashout", _cleared_rows > 0)))
		_refresh_ladder()
		_refresh_status()

func on_round_end(end_data: Dictionary) -> void:
	_is_active = false
	_busted = bool(end_data.get("busted", _busted))
	_cleared_rows = int(end_data.get("cleared_rows", _cleared_rows))
	_current_mult = float(end_data.get("mult", _current_mult))
	if end_data.has("rows"):
		_reveal_all_rows(end_data["rows"])
	_update_cashout_visual(false)
	_refresh_ladder()
	_refresh_status()

func tick(delta: float, is_active: bool, dist_to_player: float) -> void:
	if not is_active and not _is_active and dist_to_player > 18.0:
		return
	_anim_t += delta
	# Smooth tile recess/slide animation
	for key in _tiles.keys():
		var t := _tiles[key] as MeshInstance3D
		if t == null or not t.visible:
			continue
		var target_z: float = float(_tile_target_z.get(key, t.position.z))
		if absf(t.position.z - target_z) > 0.001:
			t.position.z = lerpf(t.position.z, target_z, minf(1.0, delta * 12.0))
	# Pulse active row glow
	if _is_active and _mat_active != null:
		_mat_active.emission_energy_multiplier = 0.75 + 0.35 * sin(_anim_t * 5.0)

func refresh_language() -> void:
	for pair in [
		["easy", "dt.diff.easy"],
		["medium", "dt.diff.medium"],
		["hard", "dt.diff.hard"],
	]:
		var lbl := _choice_labels.get(pair[0], null) as Label3D
		if lbl != null:
			lbl.text = tr(pair[1])
	if _cashout_lbl != null:
		_cashout_lbl.text = tr("dt.cash_out")
	_refresh_ladder()
	_refresh_status()

func _reset_board_visuals() -> void:
	for r in range(6):
		for c in range(4):
			var key := "%d_%d" % [r, c]
			var t := _tiles.get(key, null) as MeshInstance3D
			if t != null:
				t.material_override = _mat_closed
				_tile_target_z[key] = float(_tile_base_z.get(key, t.position.z))
			var lbl := _tile_labels.get(key, null) as Label3D
			if lbl != null:
				lbl.text = ""

func _highlight_active_row() -> void:
	var cfg := DragonTowerLogic.get_difficulty_config(_difficulty)
	var cols: int = int(cfg["cols"])
	for c in range(cols):
		var key := "%d_%d" % [_current_row, c]
		var t := _tiles.get(key, null) as MeshInstance3D
		if t != null:
			t.material_override = _mat_active
			_tile_target_z[key] = float(_tile_base_z.get(key, t.position.z)) + 0.025
		var lbl := _tile_labels.get(key, null) as Label3D
		if lbl != null:
			lbl.text = "?"
			lbl.modulate = Color("#FEF08A")

func _reveal_row(r: int, row_cells: Array, picked_col: int) -> void:
	for c in range(row_cells.size()):
		_set_tile_state(r, c, str(row_cells[c]), c == picked_col)

func _reveal_all_rows(rows: Array) -> void:
	for r in range(mini(6, rows.size())):
		var row_cells: Array = rows[r]
		for c in range(row_cells.size()):
			var key := "%d_%d" % [r, c]
			var lbl := _tile_labels.get(key, null) as Label3D
			if lbl != null and lbl.text.is_empty():
				_set_tile_state(r, c, str(row_cells[c]), false)

func _set_tile_state(r: int, c: int, cell: String, is_picked: bool) -> void:
	var key := "%d_%d" % [r, c]
	var t := _tiles.get(key, null) as MeshInstance3D
	var lbl := _tile_labels.get(key, null) as Label3D
	if t != null:
		if cell == "egg":
			t.material_override = _mat_egg if is_picked else _mat_dim
		else:
			t.material_override = _mat_bomb
		_tile_target_z[key] = float(_tile_base_z.get(key, t.position.z)) - 0.03
	if lbl != null:
		if cell == "egg":
			lbl.text = tr("dt.icon.egg")
			lbl.modulate = Color("#FEF08A") if is_picked else Color("#86EFAC")
		else:
			lbl.text = tr("dt.icon.bomb")
			lbl.modulate = Color("#FCA5A5")

func _update_cashout_visual(enabled: bool) -> void:
	if _cashout_node != null:
		_cashout_node.material_override = _mat_cash_on if enabled else _mat_cash_off

func _refresh_ladder() -> void:
	if _ladder_lbl == null:
		return
	var cfg := DragonTowerLogic.get_difficulty_config(_difficulty)
	var mults: Array = cfg["mults"]
	var lines: Array[String] = [tr("dt.ladder_title")]
	for r in range(mults.size() - 1, -1, -1):
		var marker := "  "
		if _is_active and r == _current_row:
			marker = "> "
		elif r < _cleared_rows:
			marker = "+ "
		lines.append("%s%d: %.2f×" % [marker, r + 1, float(mults[r])])
	_ladder_lbl.text = "\n".join(lines)

func _refresh_status() -> void:
	if _status_lbl == null:
		return
	if _is_active:
		_status_lbl.text = "%s %.2f×" % [tr("dt.current_mult"), _current_mult]
	elif _busted:
		_status_lbl.text = tr("dt.busted")
	elif _current_mult > 0.0:
		_status_lbl.text = "%s %.2f×" % [tr("dt.cashed_out"), _current_mult]
	else:
		_status_lbl.text = tr("dt.ready_hint")

func _on_tile_clicked(row_idx: int, col_idx: int) -> void:
	if not _is_active or row_idx != _current_row:
		return
	_request_action({"action": "pick", "row": row_idx, "col": col_idx})

func _request_choice(val: Variant) -> void:
	if _is_active or _machine == null:
		return
	if _machine.has_method("request_choice"):
		_machine.call("request_choice", val)
	elif _machine.has_method("_pick_choice"):
		_machine.call("_pick_choice", val)

func _request_action(act_dict: Dictionary) -> void:
	if not _is_active or _machine == null:
		return
	if _machine.has_method("request_action"):
		_machine.call("request_action", act_dict)
